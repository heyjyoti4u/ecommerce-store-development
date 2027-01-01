import 'server-only'
import { cache } from 'react'
import { cached } from '@/lib/redis'
import { guardedFetch } from '@/lib/http'
import { createClient } from '@supabase/supabase-js'
import type { Product } from '@/lib/store-products'
import { freeGiftIds } from '@/lib/promotions'
import { optimizedImage } from '@/lib/images'
import { log } from '@/lib/logger'

function getSupabaseConfig() {
  const url = process.env.ECOMMERCE_STORE_SUPABASE_URL ?? process.env.SUPABASE_URL
    ?? process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.ECOMMERCE_STORE_SUPABASE_SECRET_KEY ?? process.env.ECOMMERCE_STORE_SUPABASE_SERVICE_ROLE_KEY
    ?? process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
    ?? process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_ANON_KEY
    ?? process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_PUBLISHABLE_KEY
    ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  return { url, key }
}

export function hasCatalogConfiguration() {
  const { url, key } = getSupabaseConfig()
  return Boolean(url && key)
}

export function getServerSupabase() {
  const { url, key } = getSupabaseConfig()
  if (!url || !key) throw new Error('Supabase catalog is not configured.')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, db: { retry: false }, global: { fetch: guardedFetch('supabase', 8_000) } })
}

function toOptions(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
  if (typeof value === 'string') { try { const parsed: unknown=JSON.parse(value); return Array.isArray(parsed)?parsed.filter((item):item is string=>typeof item==='string'&&item.trim().length>0):[] } catch { return [] } }
  return []
}

async function loadCatalog(): Promise<{ value: Product[]; store: boolean }> {
  const db = getServerSupabase()
  const baseColumns = 'id,name,category,price,image,alt,description,sizes,colors,badge,old_price,variant_images,gallery_images,active'
  const extendedColumns = baseColumns.replace(',active', ',fit_type,fabric,fabric_gsm,size_chart,active')

  const loadProducts = (columns: string) => db.from('products').select(columns).eq('active', true).order('created_at', { ascending: false })

  const [initialResult, inventoryResult] = await Promise.all([
    loadProducts(extendedColumns),
    db.from('product_inventory').select('product_id,size,color,stock_on_hand'),
  ])

  let data = initialResult.data
  let error = initialResult.error

  // Older databases may not have the optional size-guide columns yet.
  // Keep the storefront build and catalog usable until the SQL migration is applied.
  if (error?.code === '42703' && /fit_type|fabric_gsm|size_chart|fabric/.test(error.message)) {
    log.warn('catalog.size_guide_columns_missing')
    const fallback = await loadProducts(baseColumns)
    data = fallback.data
    error = fallback.error
  }

  if (error) {
    log.error('catalog.products_failed', error.message, { code: error.code })
    throw new Error('Could not load products: ' + error.message)
  }

  const { data: inventory, error: inventoryError } = inventoryResult
  if (inventoryError) log.error('catalog.inventory_failed', inventoryError.message, { code: inventoryError.code })

  // Group once, instead of scanning every stock row for every product.
  const stockByProduct = new Map<string, Record<string, number>>()
  for (const row of inventory ?? []) {
    const entry = stockByProduct.get(row.product_id) ?? {}
    entry[row.size + '||' + row.color] = Number(row.stock_on_hand)
    stockByProduct.set(row.product_id, entry)
  }

  const products = (data ?? []).filter((row: any) => !freeGiftIds.has(row.id)).map((row: any) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    price: Number(row.price),
    oldPrice: row.old_price ? Number(row.old_price) : undefined,
    image: optimizedImage(row.image),
    hoverImage: undefined,
    variantImages: (() => {
      const fromDb = row.variant_images
        ? Object.fromEntries(Object.entries(row.variant_images as Record<string, unknown>).map(([color, images]) => [color, toOptions(images).map(optimizedImage)]))
        : {}
      // Every colour must have a photo: colours missing in the DB fall back to the main photo
      // (for the hoodie the main photo is the black one, so "black" still shows correctly).
      const colors: string[] = toOptions(row.colors)
      const completed = Object.fromEntries(colors.map((color) => [color, fromDb[color]?.length ? fromDb[color] : [optimizedImage(row.image)]]))
      return colors.length ? completed : undefined
    })(),
    galleryImages: toOptions(row.gallery_images).map(optimizedImage),
    alt: (typeof row.alt === 'string' && row.alt.trim()) || row.name,
    description: (typeof row.description === 'string' && row.description.trim()) || `${row.name} from ORO — everyday ${String(row.category ?? '').toLowerCase() || 'essentials'}, priced in Indian rupees.`,
    sizes: toOptions(row.sizes),
    colors: toOptions(row.colors),
    badge: row.badge ?? undefined,
    fitType: row.fit_type ?? undefined,
    fabric: row.fabric ?? undefined,
    fabricGsm: row.fabric_gsm ?? undefined,
    sizeChart: Array.isArray(row.size_chart) ? row.size_chart : [],
    inventory: stockByProduct.get(row.id) ?? {},
  })) as Product[]
  // Never cache a catalogue whose stock failed to load.
  return { value: products, store: !inventoryError }
}

/** Straight from the database, for anything that must show the current price and stock. */
export const getFreshCatalog = async () => (await loadCatalog()).value

/** For browsing: one read per request, shared across requests for a minute when Redis is set up. */
export const getCatalog = cache((): Promise<Product[]> => cached('oro:catalog:v1', 60, loadCatalog))

export async function getProduct(slug: string) {
  const catalog = await getCatalog()
  return catalog.find((product) => product.id === slug)
}

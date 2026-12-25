import { cache } from 'react'
import { createClient } from '@supabase/supabase-js'
import type { Product } from '@/lib/store-products'
import { freeGiftIds } from '@/lib/promotions'
import { optimizedImage } from '@/lib/images'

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

function getServerSupabase() {
  const { url, key } = getSupabaseConfig()
  if (!url || !key) throw new Error('Supabase catalog is not configured.')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

function toOptions(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
  if (typeof value === 'string') { try { const parsed: unknown=JSON.parse(value); return Array.isArray(parsed)?parsed.filter((item):item is string=>typeof item==='string'&&item.trim().length>0):[] } catch { return [] } }
  return []
}

/** Cached per request, so page metadata and page body share one database read. */
export const getCatalog = cache(async (): Promise<Product[]> => {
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
    console.warn('CATALOG: optional product size-guide columns are missing; using the base product fields. Apply supabase/product-size-guide-and-cod-whatsapp.sql to enable size-guide data.')
    const fallback = await loadProducts(baseColumns)
    data = fallback.data
    error = fallback.error
  }

  if (error) {
    console.error(`CATALOG products error: ${error.code} ${error.message}`)
    throw new Error('Could not load products: ' + error.message)
  }

  const { data: inventory, error: inventoryError } = inventoryResult
  if (inventoryError) console.error(`CATALOG inventory error: ${inventoryError.code} ${inventoryError.message}`)

  const stock = new Map<string, number>()
  for (const row of inventory ?? []) stock.set(row.product_id + '||' + row.size + '||' + row.color, Number(row.stock_on_hand))

  return (data ?? []).filter((row: any) => !freeGiftIds.has(row.id)).map((row: any) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    price: Number(row.price),
    oldPrice: row.old_price ? Number(row.old_price) : undefined,
    image: optimizedImage(row.image),
    hoverImage: undefined,
    variantImages: row.variant_images ? Object.fromEntries(Object.entries(row.variant_images as Record<string, unknown>).map(([color, images]) => [color, toOptions(images).map(optimizedImage)])) : undefined,
    galleryImages: toOptions(row.gallery_images).map(optimizedImage),
    alt: row.alt,
    description: row.description,
    sizes: toOptions(row.sizes),
    colors: toOptions(row.colors),
    badge: row.badge ?? undefined,
    fitType: row.fit_type ?? undefined,
    fabric: row.fabric ?? undefined,
    fabricGsm: row.fabric_gsm ?? undefined,
    sizeChart: Array.isArray(row.size_chart) ? row.size_chart : [],
    inventory: Object.fromEntries(stock.entries().filter(([key]) => key.startsWith(row.id + '||')).map(([key, value]) => [key.slice(row.id.length + 2), value])),
  })) as Product[]
})

export async function getProduct(slug: string) {
  const catalog = await getCatalog()
  return catalog.find((product) => product.id === slug)
}

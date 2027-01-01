import { NextResponse } from 'next/server'
import { getFreshCatalog } from '@/lib/catalog'
import { api } from '@/lib/api'
import { log } from '@/lib/logger'

export const dynamic = 'force-dynamic'

/** Current price, options and stock for the products in a saved bag. */
export const GET = api('products', { limit: 300, windowSeconds: 60 }, async (request) => {
  const ids = new Set((new URL(request.url).searchParams.get('ids') ?? '').split(',').filter(Boolean).slice(0, 30))
  try {
    const catalog = await getFreshCatalog()
    // No ids given: return the whole active catalog (public product data only).
    const products = ids.size ? catalog.filter((product) => ids.has(product.id)) : catalog
    return NextResponse.json({ products }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (cause) {
    log.error('products.refresh_failed', cause)
    return NextResponse.json({ error: 'Could not load products.' }, { status: 503 })
  }
})

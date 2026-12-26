import { NextResponse } from 'next/server'
import { getFreshCatalog } from '@/lib/catalog'

export const dynamic = 'force-dynamic'

/** Current price, options and stock for the products in a saved bag. */
export async function GET(request: Request) {
  const ids = new Set((new URL(request.url).searchParams.get('ids') ?? '').split(',').filter(Boolean).slice(0, 30))
  try {
    const catalog = await getFreshCatalog()
    return NextResponse.json({ products: catalog.filter((product) => ids.has(product.id)) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (cause) {
    console.error('[products] Could not refresh the bag:', cause instanceof Error ? cause.message : 'Unknown error')
    return NextResponse.json({ error: 'Could not load products.' }, { status: 503 })
  }
}

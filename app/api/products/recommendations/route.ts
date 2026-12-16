import { NextResponse } from 'next/server'
import { getCatalog } from '@/lib/catalog'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const excludedIds = new Set((url.searchParams.get('exclude') ?? '').split(',').filter(Boolean))
    const catalog = await getCatalog()
    const products = catalog.filter((product) => !excludedIds.has(product.id)).slice(0, 6)
    return NextResponse.json({ products }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  } catch (error) {
    console.error('CART_RECOMMENDATIONS_ERROR', error)
    return NextResponse.json({ error: 'Could not load recommendations.' }, { status: 500 })
  }
}

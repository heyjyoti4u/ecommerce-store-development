import { NextResponse } from 'next/server'
import { getCatalog } from '@/lib/catalog'
import { api } from '@/lib/api'
import { log } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export const GET = api('recommendations', { limit: 300, windowSeconds: 60 }, async (request) => {
  try {
    const url = new URL(request.url)
    const excludedIds = new Set((url.searchParams.get('exclude') ?? '').split(',').filter(Boolean))
    const catalog = await getCatalog()
    const products = catalog.filter((product) => !excludedIds.has(product.id)).slice(0, 6)
    return NextResponse.json({ products }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  } catch (error) {
    log.error('recommendations.failed', error)
    return NextResponse.json({ error: 'Could not load recommendations.' }, { status: 500 })
  }
})

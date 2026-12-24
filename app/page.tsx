import Storefront from '@/components/storefront'
import { getCatalog } from '@/lib/catalog'

// Prices and stock change between deployments, so never bake them in at build time.
export const dynamic = 'force-dynamic'
export const metadata = { alternates: { canonical: '/' } }

export default async function Page() {
  // The home page still renders (without the product grid) if the catalog is down.
  const products = await getCatalog().catch((cause: unknown) => {
    console.error('[home] Catalog unavailable:', cause instanceof Error ? cause.message : 'Unknown error')
    return []
  })
  return <Storefront products={products} />
}

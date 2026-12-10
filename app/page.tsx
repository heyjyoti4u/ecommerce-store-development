import Storefront from '@/components/storefront'
import { getCatalog, hasCatalogConfiguration } from '@/lib/catalog'

export default async function Page() {
  const products = hasCatalogConfiguration() ? await getCatalog({ badge: 'Bestsellers' }) : []
  return <Storefront products={products} />
}

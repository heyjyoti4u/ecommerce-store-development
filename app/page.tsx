import { supportEmail } from '@/lib/site'
import Storefront from '@/components/storefront'
import { getCatalog } from '@/lib/catalog'
import JsonLd from '@/components/json-ld'
import { absoluteUrl, pageMetadata } from '@/lib/seo'
import { log } from '@/lib/logger'

// Prices and stock change between deployments, so never bake them in at build time.
export const dynamic = 'force-dynamic'
export const metadata = pageMetadata({ title: 'ORO — Everyday clothes, bags & accessories', description: 'Shop everyday clothes, bags and accessories from ORO in India. Free shipping on orders of ₹699 or more and a free gift from ₹999.', path: '/' })

const siteSchema = [
  { '@context': 'https://schema.org', '@type': 'Organization', name: 'ORO', url: absoluteUrl('/'), logo: absoluteUrl('/oro-app-icon-512.png'), ...(supportEmail && { email: supportEmail }) },
  { '@context': 'https://schema.org', '@type': 'WebSite', name: 'ORO', url: absoluteUrl('/'), inLanguage: 'en-IN' },
]

export default async function Page() {
  // The home page still renders (without the product grid) if the catalog is down.
  const products = await getCatalog().catch((cause: unknown) => {
    log.error('home.catalog_failed', cause)
    return []
  })
  return <><JsonLd data={siteSchema} /><Storefront products={products} /></>
}

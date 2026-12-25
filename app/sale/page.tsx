import Link from 'next/link'
import StoreHeader from '@/components/store-header'
import ProductCatalog from '@/components/storefront/product-catalog'
import { getCatalog } from '@/lib/catalog'
import JsonLd from '@/components/json-ld'
import { breadcrumbSchema, itemListSchema, pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata({ title: 'The ORO Sale — marked-down everyday pieces', description: 'Shop marked-down ORO clothing, bags and accessories. Sale prices are shown in Indian rupees.', path: '/sale' })

export const dynamic = 'force-dynamic'

export default async function SalePage() {
  const catalog = await getCatalog()
  const saleProducts = catalog.filter((product) => product.oldPrice && product.oldPrice > product.price)

  return <>
    <StoreHeader />
    <JsonLd data={breadcrumbSchema([{ name: 'Home', path: '/' }, { name: 'Sale', path: '/sale' }])} />
    <JsonLd data={itemListSchema(saleProducts)} />
    <main className="store-page sale-page">
      <div className="store-breadcrumb"><Link href="/">Home</Link><span>/</span> Sale</div>
      <header className="sale-hero">
        <span className="sale-hero-label">The ORO sale</span>
        <h1 className="section-title">Good things, a little less.</h1>
        <p className="section-intro">A considered edit of marked-down pieces. The reduced price is already applied — no code needed.</p>
        <div className="sale-hero-perks"><span>Free shipping from ₹699</span><span>Choose a gift from ₹999</span></div>
      </header>
      <ProductCatalog products={saleProducts} />
    </main>
  </>
}

import Link from 'next/link'
import StoreHeader from '@/components/store-header'
import ProductCatalog from '@/components/storefront/product-catalog'
import { products } from '@/lib/store-products'
import { getCatalog } from '@/lib/catalog'

export const metadata = {
  title: 'The ORO Sale — Marked-down everyday pieces',
  description: 'Shop marked-down ORO clothing, bags and accessories. Sale prices are shown in Indian rupees.',
  alternates: { canonical: '/sale' },
}

export default async function SalePage() {
  const catalog = await getCatalog().catch((cause: unknown) => {
    if (cause instanceof Error && cause.message === 'Supabase catalog is not configured.') return products
    throw cause
  })
  const saleProducts = catalog.filter((product) => product.oldPrice && product.oldPrice > product.price)

  return <>
    <StoreHeader />
    <main className="store-page sale-page">
      <div className="store-breadcrumb"><Link href="/">Home</Link><span>/</span> Sale</div>
      <header className="sale-hero">
        <span className="sale-hero-label">The ORO sale</span>
        <h1 className="section-title">Good things, a little less.</h1>
        <p className="section-intro">A considered edit of marked-down pieces. The reduced price is already applied — no code needed.</p>
        <div className="sale-hero-perks"><span>Free shipping over ₹699</span><span>Choose a gift over ₹999</span></div>
      </header>
      <ProductCatalog products={saleProducts} />
    </main>
  </>
}

import Link from 'next/link'
import StoreHeader from '@/components/store-header'
import ProductCatalog from '@/components/storefront/product-catalog'
import JsonLd from '@/components/json-ld'
import { getCatalog } from '@/lib/catalog'
import { getCampaigns } from '@/lib/campaigns'
import { categoryCopy, findCategory } from '@/lib/categories'
import { breadcrumbSchema, itemListSchema, pageMetadata } from '@/lib/seo'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type Props = { searchParams: Promise<{ category?: string }> }

export async function generateMetadata({ searchParams }: Props) {
  const category = findCategory((await searchParams).category)
  return pageMetadata(category
    ? { title: categoryCopy[category].title, description: categoryCopy[category].description, path: `/products?category=${category}` }
    : { title: 'Shop all clothing, bags & accessories | ORO', description: 'Explore thoughtful clothing, bags and accessories from ORO. Prices in Indian rupees.', path: '/products' })
}

export default async function ProductsPage({ searchParams }: Props) {
  const [params, products, looks] = await Promise.all([searchParams, getCatalog(), getCampaigns()])
  const category = findCategory(params.category)
  const shown = category ? products.filter((product) => product.category === category) : products
  const trail = [{ name: 'Home', path: '/' }, { name: 'Shop', path: '/products' }, ...(category ? [{ name: category, path: `/products?category=${category}` }] : [])]

  return <><StoreHeader /><JsonLd data={breadcrumbSchema(trail)} /><JsonLd data={itemListSchema(shown)} />
    <main className="store-page shop-page">
      <nav className="store-breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span>{category ? <><Link href="/products">Shop</Link><span>/</span>{category}</> : 'Shop'}</nav>
      <h1 className="shop-title">{category ?? 'Shop all'}</h1>
      <ProductCatalog key={category ?? 'all'} products={products} initialCategory={category} campaigns={looks} linked />
    </main></>
}

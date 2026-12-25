import Link from 'next/link'
import StoreHeader from '@/components/store-header'
import ProductCatalog from '@/components/storefront/product-catalog'
import JsonLd from '@/components/json-ld'
import { getCatalog } from '@/lib/catalog'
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
  const [params, products] = await Promise.all([searchParams, getCatalog()])
  const category = findCategory(params.category)
  const shown = category ? products.filter((product) => product.category === category) : products
  const trail = [{ name: 'Home', path: '/' }, { name: 'Shop', path: '/products' }, ...(category ? [{ name: category, path: `/products?category=${category}` }] : [])]

  return <><StoreHeader /><JsonLd data={breadcrumbSchema(trail)} /><JsonLd data={itemListSchema(shown)} />
    <main className="store-page">
      <nav className="store-breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span>{category ? <><Link href="/products">Shop</Link><span>/</span>{category}</> : 'Shop'}</nav>
      <div className="store-page-heading"><span className="section-kicker">Thoughtfully chosen, ready for everyday</span><h1 className="section-title">{category ? categoryCopy[category].heading : 'The good things.'}</h1><p className="section-intro">{category ? categoryCopy[category].description : 'Considered clothes, useful bags and little extras. All prices shown in Indian rupees.'}</p></div>
      <ProductCatalog key={category ?? 'all'} products={products} initialCategory={category} linked />
    </main></>
}

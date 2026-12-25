import Link from 'next/link'
import { notFound } from 'next/navigation'
import StoreHeader from '@/components/store-header'
import ProductDetailExperience from '@/components/storefront/product-detail-experience'
import { getCatalog, getProduct } from '@/lib/catalog'
import JsonLd from '@/components/json-ld'
import { absoluteUrl, breadcrumbSchema, pageMetadata } from '@/lib/seo'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getProduct(slug)
  if (!product) return { title: 'Product not found — ORO', robots: { index: false } }
  return pageMetadata({ title: `${product.name} — ORO`, description: product.description.slice(0, 160), path: `/products/${product.id}`, image: { url: product.image, alt: product.alt } })
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const catalog = await getCatalog()
  const product = catalog.find((item) => item.id === slug)
  if (!product) notFound()
  const recommendations = catalog
    .filter((item) => item.id !== product.id)
    .sort((a, b) => Number(b.category === product.category) - Number(a.category === product.category))
    .slice(0, 4)
  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: [product.image, ...(product.galleryImages ?? [])].map((image) => absoluteUrl(image)),
    sku: product.id,
    brand: { '@type': 'Brand', name: 'ORO' },
    offers: {
      '@type': 'Offer',
      url: absoluteUrl(`/products/${product.id}`),
      priceCurrency: 'INR',
      price: product.price,
      itemCondition: 'https://schema.org/NewCondition',
      availability: Object.values(product.inventory ?? {}).length && Object.values(product.inventory ?? {}).every((stock) => stock <= 0) ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
    },
  }
  const trail = [{ name: 'Home', path: '/' }, { name: 'Shop', path: '/products' }, { name: product.name, path: `/products/${product.id}` }]
  return <><StoreHeader /><JsonLd data={productSchema} /><JsonLd data={breadcrumbSchema(trail)} /><main className="store-page product-detail-page"><div className="store-breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/products" prefetch>Shop</Link><span>/</span>{product.name}</div><ProductDetailExperience key={product.id} product={product} recommendations={recommendations} /></main></>
}

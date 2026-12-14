import Link from 'next/link'
import { notFound } from 'next/navigation'
import StoreHeader from '@/components/store-header'
import ProductDetailExperience from '@/components/storefront/product-detail-experience'
import { getCatalog, getProduct } from '@/lib/catalog'
import { formatPrice } from '@/lib/store-products'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getProduct(slug)
  return {
    title: product ? `${product.name} — ORO` : 'Product — ORO',
    description: product?.description ?? 'Shop ORO everyday essentials.',
    alternates: { canonical: product ? `/products/${product.id}` : '/products' },
    openGraph: product ? { type: 'website', title: `${product.name} — ORO`, description: product.description, images: [{ url: product.image, alt: product.alt }] } : undefined,
  }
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
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://oro.store'
  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: [product.image, ...product.galleryImages ?? []].map((image) => image.startsWith('http') ? image : new URL(image, siteUrl).toString()),
    sku: product.id,
    brand: { '@type': 'Brand', name: 'ORO' },
    offers: {
      '@type': 'Offer',
      url: new URL(`/products/${product.id}`, siteUrl).toString(),
      priceCurrency: 'INR',
      price: product.price,
      availability: product.inventory && Object.values(product.inventory).some((stock) => stock > 0) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  }
  return <><StoreHeader /><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema).replace(/</g, '\\\\u003c') }} /><main className="store-page product-detail-page"><div className="store-breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/products" prefetch>Shop</Link><span>/</span>{product.name}</div><ProductDetailExperience product={product} recommendations={recommendations} /></main></>
}

import type { Metadata } from 'next'
import { siteUrl } from '@/lib/site'

const shareImage = { url: '/og-image.jpg', width: 1200, height: 630, alt: 'ORO linen dress, carryall and poplin shirt' }

/** Title, description, canonical and share cards for one indexable page. */
export function pageMetadata({ title, description, path, image }: { title: string; description: string; path: string; image?: { url: string; alt: string } }): Metadata {
  const images = [image ?? shareImage]
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', locale: 'en_IN', siteName: 'ORO', url: path, title, description, images },
    twitter: { card: 'summary_large_image', title, description, images },
  }
}

export const absoluteUrl = (path: string) => new URL(path, siteUrl).toString()

export function breadcrumbSchema(trail: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.name, item: absoluteUrl(item.path) })),
  }
}

export function itemListSchema(products: Array<{ id: string; name: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: products.map((product, index) => ({ '@type': 'ListItem', position: index + 1, name: product.name, url: absoluteUrl(`/products/${encodeURIComponent(product.id)}`) })),
  }
}

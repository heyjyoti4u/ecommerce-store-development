import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site'
import { getCatalog } from '@/lib/catalog'
import { productCategories } from '@/lib/categories'


export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: new URL('/', siteUrl).toString(), changeFrequency: 'daily', priority: 1 },
    { url: new URL('/products', siteUrl).toString(), changeFrequency: 'daily', priority: 0.9 },
    ...productCategories.map((name) => ({ url: new URL(`/products?category=${name}`, siteUrl).toString(), changeFrequency: 'daily' as const, priority: 0.7 })),
    { url: new URL('/sale', siteUrl).toString(), changeFrequency: 'daily', priority: 0.8 },
    { url: new URL('/about', siteUrl).toString(), changeFrequency: 'monthly', priority: 0.5 },
    { url: new URL('/shipping', siteUrl).toString(), changeFrequency: 'monthly', priority: 0.5 },
  ]
  try {
    const products = await getCatalog()
    return [...staticRoutes, ...products.map((product) => ({
      url: new URL(`/products/${encodeURIComponent(product.id)}`, siteUrl).toString(),
     
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }))]
  } catch (error) {
    console.error('[sitemap] Could not load product URLs:', error instanceof Error ? error.message : 'Unknown error')
    return staticRoutes
  }
}

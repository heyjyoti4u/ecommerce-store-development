import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site'
import { getCatalog } from '@/lib/catalog'


export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: new URL('/', siteUrl).toString(), lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: new URL('/products', siteUrl).toString(), lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: new URL('/sale', siteUrl).toString(), lastModified: now, changeFrequency: 'daily', priority: 0.8 },
    { url: new URL('/about', siteUrl).toString(), lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: new URL('/shipping', siteUrl).toString(), lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
  ]
  try {
    const products = await getCatalog()
    return [...staticRoutes, ...products.map((product) => ({
      url: new URL(`/products/${encodeURIComponent(product.id)}`, siteUrl).toString(),
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }))]
  } catch (error) {
    console.error('[sitemap] Could not load product URLs:', error instanceof Error ? error.message : 'Unknown error')
    return staticRoutes
  }
}

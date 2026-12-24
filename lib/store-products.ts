export type Product = {
  id: string
  name: string
  category: string
  price: number
  oldPrice?: number
  image: string
  hoverImage?: string
  variantImages?: Record<string, string[]>
  galleryImages?: string[]
  alt: string
  description: string
  sizes: string[]
  colors: string[]
  badge?: string
  inventory?: Record<string, number>
  fitType?: string
  fabric?: string
  fabricGsm?: string
  sizeChart?: Array<{ size: string; chest?: number; waist?: number; hip?: number; shoulder?: number; length?: number }>
}

export function getProductImages(product: Product, color = product.colors[0] ?? '') {
  const variantGallery = product.variantImages?.[color]?.filter(Boolean) ?? []
  const primaryImages = variantGallery.length ? variantGallery : [product.image]
  const gallery = [...primaryImages, ...(product.galleryImages ?? []), product.hoverImage]
  return [...new Set(gallery.filter((image): image is string => Boolean(image)))]
}

export const formatPrice = (amount: number) => `₹${amount.toLocaleString('en-IN')}`

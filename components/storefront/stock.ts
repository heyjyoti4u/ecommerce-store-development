import { getVariantStock } from '@/lib/cart'
import type { Product } from '@/lib/store-products'

export { getVariantStock }

export function isVariantAvailable(product: Product, size: string, color: string): boolean {
  const stock = getVariantStock(product, size, color)
  return stock === null || stock > 0
}

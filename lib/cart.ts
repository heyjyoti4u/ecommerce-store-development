import type { Product } from './store-products.ts'

export type CartLine = { product: Product; size: string; color: string; quantity: number }

export const MAX_PER_VARIANT = 10
export const cartKey = (line: CartLine) => `${line.product.id}:${line.size}:${line.color}`

/** Tracked stock for a variant, or null when stock is not tracked for it. */
export function getVariantStock(product: Product, size: string, color: string): number | null {
  const key = `${size}||${color}`
  return product.inventory && Object.prototype.hasOwnProperty.call(product.inventory, key) ? product.inventory[key] : null
}

export function maxAllowed(product: Product, size: string, color: string) {
  const stock = getVariantStock(product, size, color)
  return stock === null ? MAX_PER_VARIANT : Math.max(0, Math.min(MAX_PER_VARIANT, stock))
}

export function mergeCartLine(items: CartLine[], addition: CartLine) {
  const existing = items.find((line) => cartKey(line) === cartKey(addition))
  const max = maxAllowed(addition.product, addition.size, addition.color)
  if (max === 0) return items
  if (!existing) return [...items, { ...addition, quantity: Math.min(max, addition.quantity) }]
  return items.map((line) => line === existing ? { ...line, product: addition.product, quantity: Math.min(max, line.quantity + addition.quantity) } : line)
}

/**
 * Brings a saved bag up to date with the live catalog: current prices, quantities
 * clamped to stock, and unavailable products or options removed.
 * `requested` limits this to the ids that were actually looked up.
 */
export function reconcileCart(items: CartLine[], live: Product[], requested: Set<string>) {
  const byId = new Map(live.map((product) => [product.id, product]))
  return items.flatMap((line) => {
    if (!requested.has(line.product.id)) return [line]
    const product = byId.get(line.product.id)
    if (!product) return []
    if (product.sizes.length && !product.sizes.includes(line.size)) return []
    if (product.colors.length && !product.colors.includes(line.color)) return []
    const max = maxAllowed(product, line.size, line.color)
    return max ? [{ ...line, product, quantity: Math.min(max, line.quantity) }] : []
  })
}

/** The first colour and size that can actually be bought, so pages do not open on a sold-out option. */
export function firstAvailableVariant(product: Product) {
  const colors = product.colors.length ? product.colors : ['']
  const sizes = product.sizes.length ? product.sizes : ['']
  for (const color of colors) for (const size of sizes) if (maxAllowed(product, size, color) > 0) return { color, size }
  return { color: colors[0], size: sizes[0] }
}

export function isSoldOut(product: Product) {
  const { color, size } = firstAvailableVariant(product)
  return maxAllowed(product, size, color) === 0
}

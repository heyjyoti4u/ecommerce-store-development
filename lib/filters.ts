import type { Product } from './store-products'
import { isSoldOut } from './cart.ts'
import { discountPercent } from './promotions.ts'

export const isBestseller = (product: Product) => /^best[ -]?sellers?$/i.test(product.badge?.trim() ?? '')

export const priceBands = [
  { id: 'under-1000', label: 'Under ₹1,000', min: 0, max: 999 },
  { id: '1000-1999', label: '₹1,000 – ₹1,999', min: 1000, max: 1999 },
  { id: '2000-2999', label: '₹2,000 – ₹2,999', min: 2000, max: 2999 },
  { id: '3000-up', label: '₹3,000 and above', min: 3000, max: Infinity },
]

export const sortOptions = [
  { id: 'featured', label: 'Featured' },
  { id: 'bestsellers', label: 'Best selling' },
  { id: 'price-asc', label: 'Price: low to high' },
  { id: 'price-desc', label: 'Price: high to low' },
  { id: 'discount', label: 'Biggest discount' },
] as const
export type SortId = (typeof sortOptions)[number]['id']

export type Filters = { prices: string[]; sizes: string[]; colors: string[]; bestsellers: boolean; onSale: boolean; inStock: boolean }
export const noFilters: Filters = { prices: [], sizes: [], colors: [], bestsellers: false, onSale: false, inStock: false }

export const activeFilterCount = (filters: Filters) => filters.prices.length + filters.sizes.length + filters.colors.length + Number(filters.bestsellers) + Number(filters.onSale) + Number(filters.inStock)

/** Choices within one group widen the result; separate groups narrow it. */
export function filterProducts(products: Product[], filters: Filters) {
  const bands = priceBands.filter((band) => filters.prices.includes(band.id))
  return products.filter((product) =>
    (!bands.length || bands.some((band) => product.price >= band.min && product.price <= band.max))
    && (!filters.sizes.length || filters.sizes.some((size) => product.sizes.includes(size)))
    && (!filters.colors.length || filters.colors.some((color) => product.colors.includes(color)))
    && (!filters.bestsellers || isBestseller(product))
    && (!filters.onSale || discountPercent(product.price, product.oldPrice) > 0)
    && (!filters.inStock || !isSoldOut(product)))
}

export function sortProducts(products: Product[], sort: SortId) {
  const list = [...products]
  if (sort === 'bestsellers') return list.sort((a, b) => Number(isBestseller(b)) - Number(isBestseller(a)))
  if (sort === 'price-asc') return list.sort((a, b) => a.price - b.price)
  if (sort === 'price-desc') return list.sort((a, b) => b.price - a.price)
  if (sort === 'discount') return list.sort((a, b) => discountPercent(b.price, b.oldPrice) - discountPercent(a.price, a.oldPrice))
  return list
}

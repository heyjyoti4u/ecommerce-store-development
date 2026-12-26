import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filterProducts, noFilters, sortProducts } from '../lib/filters.ts'
import type { Product } from '../lib/store-products.ts'

const make = (id: string, price: number, extra: Partial<Product> = {}): Product => ({ id, name: id, category: 'Clothing', price, image: '', alt: '', description: '', sizes: ['M'], colors: ['Black'], ...extra })
const list = [make('a', 799, { badge: 'Bestsellers', oldPrice: 1699 }), make('b', 1490, { colors: ['Gold'] }), make('c', 3890, { inventory: { 'M||Black': 0 } })]
const ids = (products: Product[]) => products.map((product) => product.id).join('')

test('filters narrow across groups and widen within one', () => {
  assert.equal(ids(filterProducts(list, noFilters)), 'abc')
  assert.equal(ids(filterProducts(list, { ...noFilters, prices: ['under-1000', '3000-up'] })), 'ac')
  assert.equal(ids(filterProducts(list, { ...noFilters, prices: ['under-1000'], colors: ['Gold'] })), '')
  assert.equal(ids(filterProducts(list, { ...noFilters, bestsellers: true, onSale: true })), 'a')
  assert.equal(ids(filterProducts(list, { ...noFilters, inStock: true })), 'ab')
})

test('sorting does not change the source list', () => {
  assert.equal(ids(sortProducts(list, 'price-desc')), 'cba')
  assert.equal(ids(sortProducts(list, 'bestsellers')), 'abc')
  assert.equal(ids(list), 'abc')
})

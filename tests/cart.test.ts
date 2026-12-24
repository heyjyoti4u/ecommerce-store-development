import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getVariantStock, mergeCartLine, reconcileCart, type CartLine } from '../lib/cart.ts'
import type { Product } from '../lib/store-products.ts'

const shirt: Product = { id: 'shirt', name: 'Shirt', category: 'Clothing', price: 1000, image: '/a.png', alt: 'a', description: 'd', sizes: ['S', 'M'], colors: ['Sage'], inventory: { 'S||Sage': 3, 'M||Sage': 0 } }
const line = (size: string, quantity: number, product = shirt): CartLine => ({ product, size, color: 'Sage', quantity })

test('untracked variants report no stock limit', () => {
  assert.equal(getVariantStock(shirt, 'XL', 'Sage'), null)
})

test('adding never exceeds stock, and sold-out variants are not added', () => {
  assert.equal(mergeCartLine([line('S', 2)], line('S', 5))[0].quantity, 3)
  assert.deepEqual(mergeCartLine([], line('M', 1)), [])
})

test('a saved bag takes the live price and stock', () => {
  const live = { ...shirt, price: 1200, inventory: { 'S||Sage': 1 } }
  const [updated] = reconcileCart([line('S', 3)], [live], new Set(['shirt']))
  assert.equal(updated.product.price, 1200)
  assert.equal(updated.quantity, 1)
})

test('removed products and options leave the bag', () => {
  assert.deepEqual(reconcileCart([line('S', 1)], [], new Set(['shirt'])), [])
  assert.deepEqual(reconcileCart([line('S', 1)], [{ ...shirt, sizes: ['L'] }], new Set(['shirt'])), [])
})

test('lines that were not looked up are left alone', () => {
  assert.equal(reconcileCart([line('S', 1)], [], new Set()).length, 1)
})

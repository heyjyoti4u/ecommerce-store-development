import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { discountPercent, FREE_GIFT_THRESHOLD, FREE_SHIPPING_FEE, FREE_SHIPPING_THRESHOLD, freeGifts, shippingFor } from '../lib/promotions.ts'

const sql = readFileSync(new URL('../supabase/storefront-hardening.sql', import.meta.url), 'utf8')

test('shipping is free from the threshold', () => {
  assert.equal(shippingFor(0), 0)
  assert.equal(shippingFor(FREE_SHIPPING_THRESHOLD - 1), FREE_SHIPPING_FEE)
  assert.equal(shippingFor(FREE_SHIPPING_THRESHOLD), 0)
})

test('discount percentage', () => {
  assert.equal(discountPercent(750, 1000), 25)
  assert.equal(discountPercent(1000, 900), 0)
})

// The database decides what is charged; it must agree with what the page shows.
test('database pricing matches the storefront', () => {
  assert.ok(sql.includes(`v_subtotal >= ${FREE_SHIPPING_THRESHOLD} then 0 else ${FREE_SHIPPING_FEE}`))
  assert.ok(sql.includes(`v_subtotal < ${FREE_GIFT_THRESHOLD}`))
  for (const gift of freeGifts) {
    assert.ok(sql.includes(`('${gift.id}'`), gift.id)
    assert.ok(sql.includes(`'["${gift.sizes[0]}"]', '["${gift.colors[0]}"]'`), gift.id)
  }
})

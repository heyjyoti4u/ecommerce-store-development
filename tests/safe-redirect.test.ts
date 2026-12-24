import assert from 'node:assert/strict'
import { test } from 'node:test'
import { safeNextPath } from '../lib/safe-redirect.ts'

test('keeps paths on this site', () => {
  assert.equal(safeNextPath('/checkout?x=1'), '/checkout?x=1')
})

test('rejects anything that could leave the site', () => {
  for (const value of [null, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', 'javascript:alert(1)']) {
    assert.equal(safeNextPath(value), '/account', String(value))
  }
})

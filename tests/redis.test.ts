import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cached } from '../lib/redis.ts'

test('cache is optional, fills once, and survives an outage', async () => {
  let loads = 0
  const load = async () => ({ value: ++loads, store: true })
  delete process.env.UPSTASH_REDIS_REST_URL
  assert.equal(await cached('k', 60, load), 1)

  process.env.UPSTASH_REDIS_REST_URL = 'https://redis.test'
  process.env.UPSTASH_REDIS_REST_TOKEN = 't'
  const store = new Map<string, string>()
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (_url: string, init: { body: string }) => {
    const [name, key, value] = JSON.parse(init.body) as string[]
    if (name === 'SET') store.set(key, value)
    return new Response(JSON.stringify({ result: store.get(key) ?? null }))
  }) as typeof fetch
  try {
    assert.equal(await cached('k', 60, load), 2)
    assert.equal(await cached('k', 60, load), 2)
    assert.equal(await cached('partial', 60, async () => ({ value: 9, store: false })), 9)
    assert.equal(store.has('partial'), false)
    globalThis.fetch = (async () => { throw new Error('down') }) as typeof fetch
    assert.equal(await cached('k', 60, load), 3)
  } finally {
    globalThis.fetch = realFetch
    delete process.env.UPSTASH_REDIS_REST_URL
  }
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createBreaker, CircuitOpenError } from '../lib/circuit-breaker.ts'
import { guardedFetch, withTimeout } from '../lib/http.ts'
import { parseTraceparent } from '../lib/tracing.ts'
import { can } from '../lib/rbac-roles.ts'

test('breaker opens after repeated failures, then lets one probe through', async () => {
  let time = 0
  const breaker = createBreaker('x', { threshold: 2, cooldownMs: 100, now: () => time })
  const fail = () => breaker.run(async () => { throw new Error('boom') })
  await assert.rejects(fail, /boom/)
  await assert.rejects(fail, /boom/)
  await assert.rejects(fail, CircuitOpenError)
  time = 101
  let release!: (value: string) => void
  const probe = breaker.run(() => new Promise<string>((resolve) => { release = resolve }))
  await assert.rejects(breaker.run(async () => 'second'), CircuitOpenError)
  release('ok')
  assert.equal(await probe, 'ok')
  assert.equal(breaker.state, 'closed')
})

test('a slow call is cut off', async () => {
  const realFetch = globalThis.fetch
  const keepAlive = setInterval(() => {}, 1000) // timeout timers alone do not hold Node open
  globalThis.fetch = ((_url: string, init: RequestInit) => new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)))) as typeof fetch
  try { await assert.rejects(guardedFetch('slow', 20)('https://slow.test/'), { name: 'TimeoutError' }) }
  finally { globalThis.fetch = realFetch }
  await assert.rejects(withTimeout(new Promise(() => {}), 10, 'Check'), /timed out/)
  clearInterval(keepAlive)
})

test('traceparent is read only when well formed', () => {
  assert.equal(parseTraceparent(`00-${'a'.repeat(32)}-${'b'.repeat(16)}-01`)?.traceId, 'a'.repeat(32))
  for (const bad of [null, 'junk', `00-${'0'.repeat(32)}-${'b'.repeat(16)}-01`]) assert.equal(parseTraceparent(bad), null)
})

test('customers hold no staff permission', () => {
  assert.equal(can('customer', 'metrics:read'), false)
  assert.equal(can('staff', 'jobs:retry'), false)
  assert.equal(can('admin', 'jobs:retry'), true)
})

test('a probe that never settles does not hold the circuit open', async () => {
  let time = 0
  const breaker = createBreaker('x', { threshold: 1, cooldownMs: 100, now: () => time })
  await assert.rejects(breaker.run(async () => { throw new Error('boom') }))
  time = 101
  void breaker.run(() => new Promise<string>(() => {}))
  time = 250
  assert.equal(await breaker.run(async () => 'ok'), 'ok')
})

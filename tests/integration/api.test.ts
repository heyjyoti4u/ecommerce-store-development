// Route handlers, wrapper, queue and payment logic working together. Supabase and
// Razorpay are replaced at the network edge; the SQL itself is covered by test:db.
import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'

process.env.SUPABASE_URL = 'https://db.test'
process.env.SUPABASE_SECRET_KEY = 'service-key'
process.env.RAZORPAY_KEY_ID = 'rzp_test'
process.env.RAZORPAY_KEY_SECRET = 'secret'
process.env.RAZORPAY_WEBHOOK_SECRET = 'hook-secret'

type Call = { url: URL; method: string; body: any; headers: Headers }
let calls: Call[] = []
let limited = 0
let queue: unknown[] = []
let orderStatus = 'pending_payment'
let logs: any[] = []
let role: string | null = null

const realFetch = globalThis.fetch
const realLog = { log: console.log, warn: console.warn, error: console.error }
for (const level of ['log', 'warn', 'error'] as const) {
  console[level] = (line: unknown, ...rest: unknown[]) => {
    if (typeof line === 'string' && line.startsWith('{')) logs.push(JSON.parse(line))
    else realLog[level](line, ...rest)
  }
}
after(() => { globalThis.fetch = realFetch; Object.assign(console, realLog) })

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
globalThis.fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  const call = { url, method: init.method ?? 'GET', body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined, headers: new Headers(init.headers) }
  calls.push(call)
  const path = url.pathname
  if (path === '/rest/v1/rpc/hit_rate_limit') return reply(limited)
  if (path === '/rest/v1/rpc/enqueue_job') { queue.push(call.body.p_payload); return reply(null) }
  if (path === '/rest/v1/rpc/claim_jobs') return reply(queue.splice(0).map((payload, id) => ({ id: id + 1, kind: 'razorpay_event', payload, attempts: 1 })))
  if (path.startsWith('/rest/v1/rpc/')) return reply(path.endsWith('confirm_account_payment') ? { order_number: 'ORO-1' } : null)
  if (path === '/rest/v1/admin_users') return reply(role ? [{ role }] : [])
  if (path === '/rest/v1/newsletter_subscribers') return reply(null, 201)
  if (path === '/rest/v1/order_payment_attempts') return reply([{ id: 'attempt-1', order_id: 'order-1' }])
  if (path === '/rest/v1/orders') return reply([{ id: 'order-1', order_number: 'ORO-1', status: orderStatus, customer_id: 'c1', total: 899, razorpay_order_id: 'order_R1' }])
  if (path === '/rest/v1/customer_profiles') return reply([{ user_id: 'user-1' }])
  if (path === '/v1/payments/pay_P1') return reply({ id: 'pay_P1', order_id: 'order_R1', status: 'captured', amount: 89900, currency: 'INR' })
  if (path === '/v1/payments/pay_P1/refunds') return reply({ items: [] })
  if (path === '/v1/payments/pay_P1/refund') return reply({ id: 'rfnd_1', status: 'processed', amount: 89900 })
  return reply({ message: `unexpected ${path}` }, 404)
}) as typeof fetch

const newsletter = await import('../../app/api/newsletter/route.ts')
const webhook = await import('../../app/api/webhooks/razorpay/route.ts')
const jobs = await import('../../app/api/jobs/run/route.ts')
const metrics = await import('../../app/api/admin/metrics/route.ts')

beforeEach(() => { calls = []; logs = []; limited = 0; queue = []; orderStatus = 'pending_payment'; role = null; delete process.env.CRON_SECRET })

const post = (body: string, headers: Record<string, string> = {}) => new Request('https://shop.test/api', { method: 'POST', body, headers })
const paid = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_P1', order_id: 'order_R1' } } } })
const signed = (body: string) => post(body, { 'x-razorpay-signature': createHmac('sha256', 'hook-secret').update(body).digest('hex') })
const made = (path: string) => calls.filter((call) => call.url.pathname.endsWith(path))

test('a request is limited, saved, logged and measured', async () => {
  const response = await newsletter.POST(post(JSON.stringify({ email: 'A@Example.com' })))
  assert.equal(response.status, 200)
  assert.deepEqual(made('newsletter_subscribers')[0].body, { email: 'a@example.com' })
  assert.equal(made('record_latency')[0].body.p_route, 'POST newsletter')
  const line = logs.find((entry) => entry.event === 'request')
  assert.equal(line.status, 200)
  assert.equal(line.requestId, response.headers.get('x-request-id'))
  assert.ok(!JSON.stringify(logs).includes('example.com'), 'logs carry no email addresses')
})

test('over the limit: 429 and the handler never runs', async () => {
  limited = 42
  const response = await newsletter.POST(post(JSON.stringify({ email: 'a@example.com' })))
  assert.equal(response.status, 429)
  assert.equal(response.headers.get('retry-after'), '42')
  assert.equal(made('newsletter_subscribers').length, 0)
})

test('input that looks like SQL is rejected or sent as a plain value', async () => {
  assert.equal((await newsletter.POST(post(JSON.stringify({ email: "x' OR 1=1 --" })))).status, 400)
  await newsletter.POST(post(JSON.stringify({ email: "o'brien;drop@example.com" })))
  assert.equal(made('newsletter_subscribers')[0].body.email, "o'brien;drop@example.com")
})

test('a forged webhook is refused', async () => {
  const response = await webhook.POST(post(paid, { 'x-razorpay-signature': 'ab'.repeat(32) }))
  assert.equal(response.status, 400)
  assert.equal(made('confirm_account_payment').length, 0)
})

test('without a queue the payment is recorded during the request', async () => {
  assert.equal((await webhook.POST(signed(paid))).status, 200)
  assert.equal(made('confirm_account_payment').length, 1)
  assert.equal(made('enqueue_job').length, 0)
})

test('with a queue the webhook enqueues and the job records the payment', async () => {
  process.env.CRON_SECRET = 'cron'
  const response = await webhook.POST(signed(paid))
  assert.deepEqual(await response.json(), { received: true, queued: true })
  assert.equal(made('enqueue_job')[0].body.p_dedupe_key.length, 64)
  assert.equal(made('confirm_account_payment').length, 1)
  assert.equal(made('finish_job')[0].body.p_error, null)
})

test('a payment for a cancelled order is refunded with an idempotency key', async () => {
  orderStatus = 'cancelled'
  await webhook.POST(signed(paid))
  assert.equal(made('/refund')[0].headers.get('x-refund-idempotency'), 'refund-pay_P1-0-0')
})

test('the job runner and metrics are closed to strangers', async () => {
  assert.equal((await jobs.POST(post(''))).status, 503)
  process.env.CRON_SECRET = 'cron'
  assert.equal((await jobs.POST(post('', { authorization: 'Bearer wrong' }))).status, 401)
  assert.equal((await jobs.POST(post('', { authorization: 'Bearer cron' }))).status, 200)
  assert.equal((await metrics.GET(new Request('https://shop.test/api'))).status, 401)
})

test('only a staff role can read metrics', async () => {
  const request = () => new Request('https://shop.test/api', { headers: { authorization: 'Bearer good-token' } })
  assert.equal((await metrics.GET(request())).status, 403)
  role = 'admin'
  assert.equal((await metrics.GET(request())).status, 200)
})

test('a database that fails is asked once, not retried behind our back', async () => {
  const { getSupabaseServiceClient } = await import('../../lib/razorpay-server.ts')
  const normal = globalThis.fetch
  let attempts = 0
  globalThis.fetch = (async () => { attempts += 1; throw new DOMException('slow', 'TimeoutError') }) as typeof fetch
  try { assert.ok((await getSupabaseServiceClient().from('orders').select('id')).error) }
  finally { globalThis.fetch = normal }
  assert.equal(attempts, 1)
})

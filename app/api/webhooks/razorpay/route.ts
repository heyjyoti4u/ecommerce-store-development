import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { api } from '@/lib/api'
import { background } from '@/lib/background'
import { enqueueJob, queueEnabled, runDueJobs } from '@/lib/jobs'
import { log } from '@/lib/logger'
import { processRazorpayEvent, type RazorpayWebhook } from '@/lib/razorpay-events'

export const runtime = 'nodejs'

const handled = ['payment.captured', 'order.paid', 'refund.processed', 'refund.failed']

// No rate limit: the signature check already rejects anyone but Razorpay.
export const POST = api('webhooks.razorpay', null, async (request) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret) return NextResponse.json({ error: 'Webhook is not configured.' }, { status: 503 })
  const signature = request.headers.get('x-razorpay-signature') ?? ''
  const rawBody = await request.text()
  const expected = createHmac('sha256', secret).update(rawBody).digest()
  const received = Buffer.from(signature, 'hex')
  if (!signature || received.length !== expected.length || !timingSafeEqual(expected, received)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 })
  }

  try {
    const event = JSON.parse(rawBody) as RazorpayWebhook
    if (!handled.includes(event.event ?? '')) return NextResponse.json({ received: true })
    if (queueEnabled()) {
      // Acknowledge quickly and do the work afterwards. Repeat deliveries share one job.
      // The signed body is the key, because a header could be altered on a replay.
      try {
        await enqueueJob('razorpay_event', event, createHash('sha256').update(rawBody).digest('hex'))
        await background(() => runDueJobs(5))
        return NextResponse.json({ received: true, queued: true })
      } catch (cause) {
        log.warn('webhook.queue_unavailable', cause)
      }
    }
    await processRazorpayEvent(event)
    return NextResponse.json({ received: true })
  } catch (cause) {
    log.error('webhook.failed', cause)
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 })
  }
})

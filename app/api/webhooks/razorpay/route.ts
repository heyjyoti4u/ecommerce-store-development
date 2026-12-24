import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { razorpayRequest, getSupabaseServiceClient } from '@/lib/razorpay-server'
import { refundCancelledOrder } from '@/lib/refunds'

export const runtime = 'nodejs'

type RazorpayWebhook = {
  event?: string
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string; status?: string } }
    refund?: { entity?: { id?: string; payment_id?: string } }
  }
}

/** Keeps a cancelled order's refund state in step with what Razorpay reports. */
async function syncRefund(refundId: string, paymentId: string) {
  const refund = await razorpayRequest<{ id: string; status: string; notes?: { order_id?: string } }>(`payments/${paymentId}/refunds/${refundId}`)
  if (refund.status !== 'processed' && refund.status !== 'failed') return
  const service = getSupabaseServiceClient()
  // Refunds this store starts carry the order id. The event can beat our own write of the
  // refund id, so they are matched by order; others (made in the dashboard) by refund id.
  // A dashboard note could hold anything, so only a database id counts.
  const noted = refund.notes?.order_id
  const orderId = noted && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(noted) ? noted : undefined
  if (orderId) {
    const { data: order, error } = await service.from('orders').select('id,status,refund_id').eq('id', orderId).maybeSingle()
    if (error) throw new Error(error.message)
    if (!order) return
    if (order.status !== 'cancelled') {
      // Money went back but the cancellation is not recorded yet: have Razorpay send this again.
      if (refund.status === 'processed') throw new Error(`Order ${orderId} is refunded but not yet cancelled.`)
      return
    }
    // An old failed attempt must not override a newer refund.
    if (refund.status === 'failed' && order.refund_id && order.refund_id !== refundId) return
  }
  const update = service.from('orders')
    // A failed refund goes back to "paid" so it is visibly still owed and can be retried.
    .update({ payment_status: refund.status === 'processed' ? 'refunded' : 'paid', refund_id: refundId, razorpay_payment_id: paymentId })
    .eq('status', 'cancelled')
  const { error } = await (orderId ? update.eq('id', orderId) : update.eq('razorpay_payment_id', paymentId).eq('refund_id', refundId))
  if (error) throw new Error(error.message)
  if (refund.status === 'failed') console.error(`[razorpay webhook] Refund ${refundId} failed; it needs a retry.`)
}

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret) return NextResponse.json({ error: 'Webhook is not configured.' }, { status: 503 })
  const signature = request.headers.get('x-razorpay-signature') ?? ''
  const rawBody = await request.text()
  const expected = createHmac('sha256', secret).update(rawBody).digest()
  let received: Buffer
  received = Buffer.from(signature, 'hex')
  if (!signature || received.length !== expected.length || !timingSafeEqual(expected, received)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 })
  }

  try {
    const event = JSON.parse(rawBody) as RazorpayWebhook
    if (event.event === 'refund.processed' || event.event === 'refund.failed') {
      const refundId = event.payload?.refund?.entity?.id
      const refundPaymentId = event.payload?.refund?.entity?.payment_id
      if (refundId && refundPaymentId) await syncRefund(refundId, refundPaymentId)
      return NextResponse.json({ received: true })
    }
    if (!['payment.captured', 'order.paid'].includes(event.event ?? '')) return NextResponse.json({ received: true })
    const paymentId = event.payload?.payment?.entity?.id
    const orderId = event.payload?.payment?.entity?.order_id
    if (!paymentId || !orderId) return NextResponse.json({ received: true })
    const payment = await razorpayRequest<{ id: string; order_id: string; status: string; amount: number; currency: string }>(`payments/${paymentId}`)
    if (payment.status !== 'captured' || payment.order_id !== orderId) return NextResponse.json({ received: true })

    const service = getSupabaseServiceClient()
    // Database errors must return 500 so Razorpay retries; only a real "not ours" is acknowledged.
    const { data: attempt, error: attemptError } = await service.from('order_payment_attempts')
      .select('id,order_id').eq('razorpay_order_id', orderId).maybeSingle()
    if (attemptError) throw new Error(attemptError.message)
    if (!attempt) return NextResponse.json({ received: true })
    const { data: order, error: orderError } = await service.from('orders')
      .select('id,order_number,status,customer_id,total,razorpay_order_id').eq('id', attempt.order_id).maybeSingle()
    if (orderError) throw new Error(orderError.message)
    if (!order || order.razorpay_order_id !== orderId || payment.currency !== 'INR' || payment.amount !== Math.round(Number(order.total) * 100)) return NextResponse.json({ received: true })
    if (order.status === 'cancelled') {
      await refundCancelledOrder(order, paymentId)
      return NextResponse.json({ received: true })
    }
    const { data: profile, error: profileError } = await service.from('customer_profiles').select('user_id').eq('id', order.customer_id).maybeSingle()
    if (profileError) throw new Error(profileError.message)
    if (!profile?.user_id) return NextResponse.json({ received: true })
    const { error } = await service.rpc('confirm_account_payment', {
      p_user_id: profile.user_id, p_order_id: attempt.order_id, p_attempt_id: attempt.id,
      p_session_id: orderId, p_payment_intent_id: paymentId,
    })
    if (error) throw error
    return NextResponse.json({ received: true })
  } catch (cause) {
    console.error('[razorpay webhook] Processing failed:', cause instanceof Error ? cause.message : 'Unknown error')
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 })
  }
}

import { NextResponse } from 'next/server'
import { verifyFirebaseIdToken } from '@/lib/firebase/admin'
import { getSupabaseServiceClient } from '@/lib/razorpay-server'
import { ensureFullRefund, refundCancelledOrder } from '@/lib/refunds'
import { settleCapturedPayment } from '@/lib/payments'
import { api } from '@/lib/api'
import { log } from '@/lib/logger'

export const runtime = 'nodejs'

export const POST = api('orders.cancel', { limit: 20, windowSeconds: 60 }, async (request) => {
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return NextResponse.json({ error: 'Sign in to cancel an order.' }, { status: 401 })
  let firebaseUser: Awaited<ReturnType<typeof verifyFirebaseIdToken>>
  try { firebaseUser = await verifyFirebaseIdToken(authorization.slice(7)) }
  catch (cause) { log.warn('auth.verify_failed', cause, { code: (cause as { code?: string })?.code }); return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 }) }
  let body: { orderId?: unknown; reason?: unknown; onlyIfUnpaid?: unknown }
  try { body = await request.json() as typeof body }
  catch { return NextResponse.json({ error: 'Invalid cancellation request.' }, { status: 400 }) }
  const orderId = typeof body.orderId === 'string' ? body.orderId : ''
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : 'Customer requested cancellation'
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) return NextResponse.json({ error: 'Invalid order reference.' }, { status: 400 })

  // Checkout's "cancel my unpaid order" must never refund an order that has been paid.
  const onlyIfUnpaid = body.onlyIfUnpaid === true
  const alreadyPaid = (orderNumber: string) => NextResponse.json({ error: `Order ${orderNumber} has already been paid, so it was not cancelled. You can manage it from your account.`, code: 'order_paid', orderNumber }, { status: 409 })

  try {
    const service = getSupabaseServiceClient()
    const { data: profile, error: profileError } = await service.from('customer_profiles')
      .select('id,user_id').eq('firebase_uid', firebaseUser.uid).maybeSingle()
    if (profileError || !profile?.user_id) return NextResponse.json({ error: 'Customer profile not found.' }, { status: 404 })
    const { data: order, error: orderError } = await service.from('orders')
      .select('id,order_number,status,payment_status,payment_method,razorpay_order_id,razorpay_payment_id,refund_id,total')
      .eq('id', orderId).eq('customer_id', profile.id).maybeSingle()
    if (orderError || !order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
    if (order.status === 'cancelled') {
      // A repeat request finishes a refund that is still pending, or retries one that failed.
      const owed = order.razorpay_payment_id && ['paid', 'refund_pending'].includes(order.payment_status)
      const paymentStatus = owed ? await refundCancelledOrder(order, order.razorpay_payment_id) : order.payment_status
      return NextResponse.json({ orderNumber: order.order_number, status: 'cancelled', paymentStatus })
    }
    if (!['pending_payment', 'confirmed', 'processing'].includes(order.status)) return NextResponse.json({ error: 'This order can no longer be cancelled online.' }, { status: 409 })

    if (onlyIfUnpaid && (order.status !== 'pending_payment' || order.payment_status === 'paid')) return alreadyPaid(order.order_number)

    let refundId: string | null = null
    let refundStatus: string | null = null
    let paymentId = order.razorpay_payment_id
    if (order.payment_method === 'upi' && order.razorpay_order_id && order.payment_status !== 'paid') {
      const settlement = await settleCapturedPayment(profile.user_id, order)
      if (settlement.state === 'mismatch') return NextResponse.json({ error: 'The captured payment does not match this order. Please contact support.' }, { status: 409 })
      if (settlement.state === 'authorized') return NextResponse.json({ error: 'Payment is authorised but not yet captured. Please contact support before cancelling.' }, { status: 409 })
      if (settlement.state === 'paid') {
        if (onlyIfUnpaid) return alreadyPaid(order.order_number)
        paymentId = settlement.paymentId
        order.payment_status = 'paid'
      }
    }
    if (order.payment_status === 'paid' || paymentId) {
      if (!paymentId) return NextResponse.json({ error: 'The payment reference is missing. Please contact support before cancelling.' }, { status: 409 })
      const refund = await ensureFullRefund(paymentId, Math.round(Number(order.total) * 100), { order_id: order.id, order_number: order.order_number, reason })
      if (!['processed', 'pending'].includes(refund.status)) return NextResponse.json({ error: 'Razorpay has not confirmed the refund. The order was not cancelled.' }, { status: 502 })
      refundId = refund.id
      refundStatus = refund.status === 'processed' ? 'succeeded' : 'pending'
    }

    const { data, error } = await service.rpc('cancel_account_order', {
      p_user_id: profile.user_id, p_order_id: order.id, p_reason: reason,
      p_refund_id: refundId, p_refund_status: refundStatus,
    })
    if (error || !data) {
      log.error('order.cancel_update_failed', error?.message ?? 'No order returned', { orderId: order.id })
      return NextResponse.json({ error: refundId ? 'The refund was submitted, but order cancellation needs a retry. Contact support with your order number.' : 'We could not cancel the order. Please try again.' }, { status: 503 })
    }
    return NextResponse.json({ orderNumber: data.order_number, status: data.status, paymentStatus: data.payment_status })
  } catch (cause) {
    log.error('order.cancel_failed', cause)
    return NextResponse.json({ error: 'We could not process the cancellation right now. Please try again shortly.' }, { status: 503 })
  }
})

import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { razorpayRequest, getSupabaseServiceClient } from '@/lib/razorpay-server'
import { verifyFirebaseIdToken } from '@/lib/firebase/admin'
import { refundCancelledOrder } from '@/lib/refunds'
import { api } from '@/lib/api'
import { background } from '@/lib/background'
import { sendOrderEmail } from '@/lib/order-email'
import { log } from '@/lib/logger'

export const runtime = 'nodejs'

export const POST = api('checkout.confirm', { limit: 30, windowSeconds: 60 }, async (request) => {
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return NextResponse.json({ error: 'Sign in to verify this payment.' }, { status: 401 })
  let body: Record<string, unknown>
  try { body = await request.json() as Record<string, unknown> } catch { return NextResponse.json({ error: 'Invalid payment confirmation.' }, { status: 400 }) }
  const razorpay_order_id = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id : ''
  const razorpay_payment_id = typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id : ''
  const razorpay_signature = typeof body.razorpay_signature === 'string' ? body.razorpay_signature : ''
  if (!/^order_[A-Za-z0-9]+$/.test(razorpay_order_id) || !/^pay_[A-Za-z0-9]+$/.test(razorpay_payment_id) || !/^[a-f0-9]{64}$/i.test(razorpay_signature)) {
    return NextResponse.json({ error: 'Invalid Razorpay payment reference.' }, { status: 400 })
  }

  let firebaseUser: Awaited<ReturnType<typeof verifyFirebaseIdToken>>
  try { firebaseUser = await verifyFirebaseIdToken(authorization.slice(7)) }
  catch (cause) { log.warn('auth.verify_failed', cause, { code: (cause as { code?: string })?.code }); return NextResponse.json({ error: 'Please sign in again to verify this payment.' }, { status: 401 }) }

  try {
    const service = getSupabaseServiceClient()
    const { data: profile, error: profileError } = await service.from('customer_profiles')
      .select('id,user_id').eq('firebase_uid', firebaseUser.uid).maybeSingle()
    if (profileError || !profile?.user_id) return NextResponse.json({ error: 'Customer profile not found.' }, { status: 404 })
    const { data: attempt, error: attemptError } = await service.from('order_payment_attempts')
      .select('id,order_id,razorpay_order_id').eq('razorpay_order_id', razorpay_order_id).maybeSingle()
    if (attemptError || !attempt || attempt.razorpay_order_id !== razorpay_order_id) return NextResponse.json({ error: 'Payment attempt was not found.' }, { status: 404 })
    const { data: order, error: orderError } = await service.from('orders')
      .select('id,order_number,total,customer_id,status,payment_status,razorpay_order_id')
      .eq('id', attempt.order_id).maybeSingle()
    if (orderError || !order || order.razorpay_order_id !== razorpay_order_id) return NextResponse.json({ error: 'Order was not found.' }, { status: 404 })
    if (profile.id !== order.customer_id) return NextResponse.json({ error: 'This payment does not belong to your account.' }, { status: 403 })

    // Verify against the Razorpay order ID stored by our server, not a client-supplied value.
    const secret = process.env.RAZORPAY_KEY_SECRET
    if (!secret) throw new Error('Razorpay is not configured.')
    const expected = createHmac('sha256', secret).update(`${order.razorpay_order_id}|${razorpay_payment_id}`).digest()
    const received = Buffer.from(razorpay_signature, 'hex')
    if (received.length !== expected.length || !timingSafeEqual(expected, received)) return NextResponse.json({ error: 'Payment signature could not be verified.' }, { status: 400 })

    const payment = await razorpayRequest<{ id: string; order_id: string; amount: number; currency: string; status: string }>(`payments/${razorpay_payment_id}`)
    if (payment.order_id !== order.razorpay_order_id || payment.currency !== 'INR') return NextResponse.json({ error: 'Payment does not match this order.' }, { status: 409 })
    if (payment.status !== 'captured') return NextResponse.json({ state: 'pending', message: 'Your payment is not captured yet. Please check again shortly.' }, { status: 202 })
    if (payment.amount !== Math.round(Number(order.total) * 100)) return NextResponse.json({ error: 'Payment amount does not match the order total.' }, { status: 409 })
    if (order.status === 'cancelled') {
      await refundCancelledOrder(order, razorpay_payment_id)
      return NextResponse.json({ error: 'This order had already been cancelled, so your payment is being refunded to you.' }, { status: 409 })
    }

    const { data, error } = await service.rpc('confirm_account_payment', {
      p_user_id: profile.user_id, p_order_id: order.id, p_attempt_id: attempt.id,
      p_session_id: razorpay_order_id, p_payment_intent_id: razorpay_payment_id,
    })
    if (error || !data) {
      log.error('checkout.confirm_failed', error?.message ?? 'No order returned', { orderId: order.id })
      return NextResponse.json({ error: 'Payment is verified, but the order update failed. Please contact support with payment ID ' + razorpay_payment_id }, { status: 503 })
    }
    await background(() => sendOrderEmail(order.id, 'paid'))
    return NextResponse.json({ state: 'paid', orderNumber: data.order_number, total: Number(data.total), currency: 'INR' })
  } catch (cause) {
    log.error('checkout.verify_failed', cause)
    return NextResponse.json({ error: 'We could not verify the payment yet. Please do not pay again; check your order history shortly.' }, { status: 503 })
  }
})

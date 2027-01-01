import { razorpayRequest, getSupabaseServiceClient } from './razorpay-server.ts'
import { refundCancelledOrder } from './refunds.ts'
import { log } from './logger.ts'
import { sendOrderEmail } from '@/lib/order-email'

export type RazorpayWebhook = {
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
  if (refund.status === 'failed') log.error('refund.failed_needs_retry', undefined, { refundId })
}

/** Applies one verified webhook event. Safe to repeat: every write is guarded. */
export async function processRazorpayEvent(event: RazorpayWebhook): Promise<void> {
  if (event.event === 'refund.processed' || event.event === 'refund.failed') {
    const refundId = event.payload?.refund?.entity?.id
    const refundPaymentId = event.payload?.refund?.entity?.payment_id
    if (refundId && refundPaymentId) await syncRefund(refundId, refundPaymentId)
    return
  }
  if (!['payment.captured', 'order.paid'].includes(event.event ?? '')) return
  const paymentId = event.payload?.payment?.entity?.id
  const orderId = event.payload?.payment?.entity?.order_id
  if (!paymentId || !orderId) return
  const payment = await razorpayRequest<{ id: string; order_id: string; status: string; amount: number; currency: string }>(`payments/${paymentId}`)
  if (payment.status !== 'captured' || payment.order_id !== orderId) return

  const service = getSupabaseServiceClient()
  // Database errors must return 500 so Razorpay retries; only a real "not ours" is acknowledged.
  const { data: attempt, error: attemptError } = await service.from('order_payment_attempts')
    .select('id,order_id').eq('razorpay_order_id', orderId).maybeSingle()
  if (attemptError) throw new Error(attemptError.message)
  if (!attempt) return
  const { data: order, error: orderError } = await service.from('orders')
    .select('id,order_number,status,customer_id,total,razorpay_order_id').eq('id', attempt.order_id).maybeSingle()
  if (orderError) throw new Error(orderError.message)
  if (!order || order.razorpay_order_id !== orderId || payment.currency !== 'INR' || payment.amount !== Math.round(Number(order.total) * 100)) return
  if (order.status === 'cancelled') {
    await refundCancelledOrder(order, paymentId)
    return
  }
  const { data: profile, error: profileError } = await service.from('customer_profiles').select('user_id').eq('id', order.customer_id).maybeSingle()
  if (profileError) throw new Error(profileError.message)
  if (!profile?.user_id) return
  const { error } = await service.rpc('confirm_account_payment', {
    p_user_id: profile.user_id, p_order_id: attempt.order_id, p_attempt_id: attempt.id,
    p_session_id: orderId, p_payment_intent_id: paymentId,
  })
  if (error) throw error
  await sendOrderEmail(attempt.order_id, 'paid').catch((cause) => log.warn('email.failed', cause, { orderId: attempt.order_id }))
  return
}

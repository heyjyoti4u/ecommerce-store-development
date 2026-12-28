import 'server-only'
import { razorpayRequest, getSupabaseServiceClient } from '@/lib/razorpay-server'

type Refund = { id: string; status: string; amount: number }

/**
 * Refunds a captured payment in full, at most once. A retry (or the webhook racing
 * the browser) finds the earlier refund instead of asking Razorpay for a second one.
 */
export async function ensureFullRefund(paymentId: string, amountPaise: number, notes: Record<string, string>): Promise<Refund> {
  const existing = await razorpayRequest<{ items?: Refund[] }>(`payments/${paymentId}/refunds`)
  const live = (existing.items ?? []).filter((refund) => refund.status !== 'failed')
  const refunded = live.reduce((sum, refund) => sum + Number(refund.amount), 0)
  if (live.length && refunded >= amountPaise) {
    return live.find((refund) => refund.status === 'pending') ?? live[0]
  }
  return razorpayRequest<Refund>(`payments/${paymentId}/refund`, {
    method: 'POST',
    // Razorpay returns the first result for a repeated key, so two servers refunding at
    // once cannot pay twice. A failed refund changes the key so it can be tried again.
    headers: { 'X-Refund-Idempotency': `refund-${paymentId}-${refunded}-${(existing.items ?? []).length - live.length}` },
    // Every caller must send the same body under one key, so free-text notes such as
    // the customer's cancellation reason are left out. The database keeps the reason.
    body: JSON.stringify({ amount: amountPaise - refunded, notes: { order_id: notes.order_id, order_number: notes.order_number } }),
  })
}

/** Money arrived for (or is still held against) a cancelled order: send it back and record it. */
export async function refundCancelledOrder(order: { id: string; order_number: string; total: number }, paymentId: string) {
  const refund = await ensureFullRefund(paymentId, Math.round(Number(order.total) * 100), {
    order_id: order.id, order_number: order.order_number, reason: 'Order was cancelled',
  })
  if (!['processed', 'pending'].includes(refund.status)) throw new Error('Razorpay has not confirmed the refund.')
  const paymentStatus = refund.status === 'processed' ? 'refunded' : 'refund_pending'
  const update = getSupabaseServiceClient().from('orders')
    .update({ payment_status: paymentStatus, refund_id: refund.id, razorpay_payment_id: paymentId })
    .eq('id', order.id).eq('status', 'cancelled')
  // The webhook may already have recorded completion; never step back to "pending".
  const { error } = await (paymentStatus === 'refund_pending' ? update.neq('payment_status', 'refunded') : update)
  if (error) throw new Error(error.message)
  return paymentStatus
}

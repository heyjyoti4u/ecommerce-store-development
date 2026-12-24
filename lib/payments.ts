import 'server-only'
import { razorpayRequest, getSupabaseServiceClient } from '@/lib/razorpay-server'

type Payment = { id: string; status: string; amount: number; currency: string }
export type Settlement = { state: 'paid'; paymentId: string } | { state: 'authorized' | 'unpaid' | 'mismatch' }

/**
 * Asks Razorpay whether an order awaiting payment has in fact been paid, and records
 * it if so. The browser and the webhook can both miss a payment for a while.
 */
export async function settleCapturedPayment(userId: string, order: { id: string; total: number; razorpay_order_id: string }): Promise<Settlement> {
  const payments = await razorpayRequest<{ items?: Payment[] }>(`orders/${order.razorpay_order_id}/payments`)
  const captured = payments.items?.find((payment) => payment.status === 'captured')
  if (!captured) return { state: payments.items?.some((payment) => payment.status === 'authorized') ? 'authorized' : 'unpaid' }
  if (captured.currency !== 'INR' || captured.amount !== Math.round(Number(order.total) * 100)) return { state: 'mismatch' }

  const service = getSupabaseServiceClient()
  const { data: attempt, error: attemptError } = await service.from('order_payment_attempts').select('id')
    .eq('razorpay_order_id', order.razorpay_order_id).maybeSingle()
  if (attemptError || !attempt) throw new Error(attemptError?.message ?? 'Payment reference is missing.')
  const { error } = await service.rpc('confirm_account_payment', {
    p_user_id: userId, p_order_id: order.id, p_attempt_id: attempt.id,
    p_session_id: order.razorpay_order_id, p_payment_intent_id: captured.id,
  })
  if (error) throw new Error(error.message)
  return { state: 'paid', paymentId: captured.id }
}

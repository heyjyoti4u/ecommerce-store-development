import { NextResponse } from 'next/server'
import { verifyFirebaseIdToken } from '@/lib/firebase/admin'
import { getSupabaseServiceClient } from '@/lib/razorpay-server'
import { settleCapturedPayment } from '@/lib/payments'
import { api } from '@/lib/api'
import { log } from '@/lib/logger'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Whether an online order that checkout remembers is still waiting to be paid. */
export const GET = api('orders.pending', { limit: 60, windowSeconds: 60 }, async (request) => {
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return NextResponse.json({ error: 'Sign in to check an order.' }, { status: 401 })
  let firebaseUser: Awaited<ReturnType<typeof verifyFirebaseIdToken>>
  try { firebaseUser = await verifyFirebaseIdToken(authorization.slice(7)) }
  catch { return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 }) }
  const orderId = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) return NextResponse.json({ state: 'not_found' })

  try {
    const service = getSupabaseServiceClient()
    const { data: profile, error: profileError } = await service.from('customer_profiles')
      .select('id,user_id').eq('firebase_uid', firebaseUser.uid).maybeSingle()
    if (profileError) throw new Error(profileError.message)
    if (!profile?.user_id) return NextResponse.json({ state: 'not_found' })
    const { data: order, error } = await service.from('orders')
      .select('id,order_number,status,payment_status,total,razorpay_order_id')
      .eq('id', orderId).eq('customer_id', profile.id).maybeSingle()
    if (error) throw new Error(error.message)
    if (!order) return NextResponse.json({ state: 'not_found' })
    const details = { orderNumber: order.order_number, total: Number(order.total) }
    if (order.status === 'cancelled') return NextResponse.json({ state: 'cancelled', ...details })
    if (order.payment_status === 'paid') return NextResponse.json({ state: 'paid', ...details })
    if (order.status !== 'pending_payment') return NextResponse.json({ state: 'closed', ...details })
    if (order.razorpay_order_id) {
      const settlement = await settleCapturedPayment(profile.user_id, order)
      if (settlement.state === 'paid') return NextResponse.json({ state: 'paid', ...details })
    }
    return NextResponse.json({ state: 'unpaid', ...details })
  } catch (cause) {
    log.error('order.pending_check_failed', cause)
    return NextResponse.json({ error: 'Could not check the order.' }, { status: 503 })
  }
})

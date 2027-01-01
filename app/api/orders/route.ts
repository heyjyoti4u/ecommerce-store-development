import { NextResponse } from 'next/server'
import { getRazorpayCredentials, razorpayRequest, getSupabaseServiceClient } from '@/lib/razorpay-server'
import { verifyFirebaseIdToken } from '@/lib/firebase/admin'
import { settleCapturedPayment } from '@/lib/payments'
import { freeGifts, shippingFor } from '@/lib/promotions'
import { api } from '@/lib/api'
import { background } from '@/lib/background'
import { sendOrderEmail } from '@/lib/order-email'
import { log } from '@/lib/logger'

export const runtime = 'nodejs'
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const requiredFields = ['name', 'email', 'phone', 'address', 'city', 'state', 'postal'] as const

type RazorpayOrder = { id: string; amount: number; currency: string; status: string }

export const POST = api('orders.create', { limit: 30, windowSeconds: 60 }, async (request) => {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (origin && host) {
    try { if (new URL(origin).host !== host) return NextResponse.json({ error: 'Invalid checkout origin.' }, { status: 403 }) }
    catch { return NextResponse.json({ error: 'Invalid checkout origin.' }, { status: 403 }) }
  }
  if (Number(request.headers.get('content-length') ?? 0) > 64 * 1024) return NextResponse.json({ error: 'Checkout request is too large.' }, { status: 413 })

  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return NextResponse.json({ error: 'Sign in and confirm your email before placing an order.' }, { status: 401 })
  let firebaseUser: Awaited<ReturnType<typeof verifyFirebaseIdToken>>
  try { firebaseUser = await verifyFirebaseIdToken(authorization.slice(7)) }
  catch (cause) { log.warn('auth.verify_failed', cause, { code: (cause as { code?: string })?.code }); return NextResponse.json({ error: 'Please sign in again and confirm your email before placing the order.' }, { status: 401 }) }
  if (!firebaseUser.email || !firebaseUser.email_verified) return NextResponse.json({ error: 'Use your confirmed account email before placing an order.' }, { status: 403 })

  let body: Record<string, unknown>
  try { body = await request.json() as Record<string, unknown> } catch { return NextResponse.json({ error: 'Invalid checkout details.' }, { status: 400 }) }
  const customer = body.customer as Record<string, unknown> | undefined
  const items = body.items
  const paymentMethod = body.paymentMethod
  const idempotencyKey = body.idempotencyKey
  if (!customer || !Array.isArray(items) || items.length < 1 || items.length > 30) return NextResponse.json({ error: 'Your bag is empty or has too many items.' }, { status: 400 })
  if (paymentMethod !== 'cod' && paymentMethod !== 'upi') return NextResponse.json({ error: 'Choose a supported payment method.' }, { status: 400 })
  if (typeof idempotencyKey !== 'string' || !uuidPattern.test(idempotencyKey)) return NextResponse.json({ error: 'Refresh checkout and try again.' }, { status: 400 })
  // The address may hold two 240-character lines joined by a newline.
  if (requiredFields.some((field) => typeof customer[field] !== 'string' || !String(customer[field]).trim() || String(customer[field]).length > (field === 'address' ? 481 : 240))) return NextResponse.json({ error: 'Please complete all delivery details.' }, { status: 400 })
  const email = String(customer.email).trim().toLowerCase()
  const phone = String(customer.phone).replace(/\D/g, '').slice(-10)
  if (String(customer.name).trim().length < 2 || String(customer.address).trim().length < 5 || String(customer.city).trim().length < 2 || String(customer.state).trim().length < 2) return NextResponse.json({ error: 'Please complete your name, street address, city and state.' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[6-9]\d{9}$/.test(phone) || !/^\d{6}$/.test(String(customer.postal).trim())) return NextResponse.json({ error: 'Enter a valid email, 10-digit Indian mobile number and 6-digit PIN code.' }, { status: 400 })

  const service = getSupabaseServiceClient()
  const { data: profile, error: profileLookupError } = await service.from('customer_profiles')
    .select('id,user_id').eq('firebase_uid', firebaseUser.uid).maybeSingle()
  if (profileLookupError || !profile?.user_id) return NextResponse.json({ error: 'Customer profile not found. Please refresh your account and try again.' }, { status: 404 })
  if (email !== firebaseUser.email.toLowerCase()) return NextResponse.json({ error: 'Use your confirmed account email before placing an order.' }, { status: 403 })

  // A repeated request key resumes an order that already holds its stock, so the
  // availability and price checks below only apply to new orders.
  const { data: existing, error: existingError } = await service.from('orders')
    .select('id,order_number,status,payment_status,total').eq('customer_id', profile.id).eq('idempotency_key', idempotencyKey).maybeSingle()
  if (existingError) return NextResponse.json({ error: 'We could not check your order. Please try again.' }, { status: 503 })
  const expectedTotal = typeof body.expectedTotal === 'number' ? body.expectedTotal : null
  if (existing && existing.status !== 'cancelled') {
    if (existing.payment_status === 'paid') return NextResponse.json({ error: `Order ${existing.order_number} has already been paid. Check your order history.`, code: 'order_paid', orderId: existing.id }, { status: 409 })
    if (expectedTotal !== null && expectedTotal !== Number(existing.total)) return NextResponse.json({ error: 'Prices have changed since your unpaid order was saved. Cancel it below, then order again.', code: 'price_changed', orderId: existing.id }, { status: 409 })
  }

  // Re-check current product availability and configured stock from the database;
  // browser cart data is only a convenience snapshot and is not trusted.
  const catalogService = service
  const requestedProductIds = [...new Set(items.map((raw) => raw && typeof raw === 'object' ? String((raw as Record<string, unknown>).product_id ?? '') : '').filter(Boolean))]
  const { data: liveProducts, error: liveProductError } = await catalogService
    .from('products')
    .select('id,active,sizes,colors,price')
    .in('id', requestedProductIds)
  if (liveProductError) return NextResponse.json({ error: 'We could not verify product availability. Please try again.' }, { status: 503 })
  const liveProductMap = new Map((liveProducts ?? []).map((product) => [product.id, product]))
  const { data: liveStock, error: liveStockError } = await catalogService
    .from('product_inventory')
    .select('product_id,size,color,stock_on_hand')
    .in('product_id', requestedProductIds)
  if (liveStockError && liveStockError.code !== '42P01') return NextResponse.json({ error: 'We could not verify stock. Please try again.' }, { status: 503 })
  const stockMap = new Map((liveStock ?? []).map((row) => [`${row.product_id}:${row.size}:${row.color}`, Number(row.stock_on_hand)]))
  const normalized = new Map<string, { product_id: string; size: string; color: string; quantity: number }>()
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') return NextResponse.json({ error: 'Invalid item in your bag.' }, { status: 400 })
    const line = raw as Record<string, unknown>
    const product_id = typeof line.product_id === 'string' ? line.product_id : ''
    const size = typeof line.size === 'string' ? line.size.slice(0, 40) : ''
    const color = typeof line.color === 'string' ? line.color.slice(0, 40) : ''
    const quantity = Number(line.quantity)
    if (!product_id || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) return NextResponse.json({ error: 'A product option or quantity is invalid.' }, { status: 400 })
    const liveProduct = liveProductMap.get(product_id)
    if (!existing) {
      if (!liveProduct?.active) return NextResponse.json({ error: 'One of the products is no longer available.' }, { status: 409 })
      if ((Array.isArray(liveProduct.sizes) && liveProduct.sizes.length && !liveProduct.sizes.includes(size)) || (Array.isArray(liveProduct.colors) && liveProduct.colors.length && !liveProduct.colors.includes(color))) return NextResponse.json({ error: 'A selected product variant is no longer available.' }, { status: 409 })
      const available = stockMap.get(`${product_id}:${size}:${color}`)
      if (available !== undefined && quantity > available) return NextResponse.json({ error: 'The requested quantity is no longer in stock.' }, { status: 409 })
    }
    const key = `${product_id}:${size}:${color}`
    const next = (normalized.get(key)?.quantity ?? 0) + quantity
    if (next > 10) return NextResponse.json({ error: 'Maximum 10 of each product option per order.' }, { status: 400 })
    normalized.set(key, { product_id, size, color, quantity: next })
  }

  if (!existing && expectedTotal !== null) {
    const subtotal = [...normalized.values()].reduce((sum, line) => sum + (freeGifts.some((gift) => gift.id === line.product_id) ? 0 : Number(liveProductMap.get(line.product_id)?.price) * line.quantity), 0)
    if (subtotal + shippingFor(subtotal) !== expectedTotal) return NextResponse.json({ error: 'A price in your bag has changed. Check the new total, then place your order again.', code: 'price_changed' }, { status: 409 })
  }

  const { error: profileError } = await service.from('customer_profiles').update({
    full_name: String(customer.name).trim(), phone, address: String(customer.address).trim(),
    city: String(customer.city).trim(), state: String(customer.state).trim(),
    postal_code: String(customer.postal).trim(), updated_at: new Date().toISOString(),
  }).eq('id', profile.id).eq('firebase_uid', firebaseUser.uid)
  if (profileError) return NextResponse.json({ error: 'Please complete your saved profile details before placing the order.' }, { status: 400 })

  let savedOrderId = ''
  try {
    const { data: order, error: orderError } = await service.rpc('create_account_order', {
      p_user_id: profile.user_id, p_items: [...normalized.values()],
      p_payment_method: paymentMethod, p_idempotency_key: idempotencyKey,
    })
    if (orderError || !order) {
      log.error('order.create_failed', orderError?.message ?? 'No order returned')
      if (orderError?.message?.includes('Gift not eligible')) return NextResponse.json({ error: 'Your bag no longer qualifies for that complimentary gift. Remove the gift or add more to your bag.' }, { status: 400 })
      if (orderError?.message?.includes('UPI transaction limit')) return NextResponse.json({ error: 'Online payments are limited to ₹100,000 per order. Choose COD or reduce the order total.' }, { status: 400 })
      return NextResponse.json({ error: orderError?.message?.toLowerCase().includes('stock') ? 'One of the items is no longer available in that quantity.' : 'We could not save your order. Please try again in a moment.' }, { status: 503 })
    }
    // A replayed request key returns the earlier order. Never present a cancelled one as new.
    if (order.status === 'cancelled') return NextResponse.json({ error: 'That order was cancelled. Submit again to place a new one.', code: 'order_cancelled' }, { status: 409 })

    if (paymentMethod === 'cod') {
      const { error: verificationError } = await service.from('orders').update({ cod_whatsapp_status: 'pending' }).eq('id', order.order_id).eq('cod_whatsapp_status', 'not_required')
      if (verificationError) {
        log.error('order.cod_status_failed', verificationError.message)
        return NextResponse.json({ error: 'Your order was saved, but WhatsApp confirmation setup failed. Please contact support with your order number.' }, { status: 503 })
      }
      await background(() => sendOrderEmail(order.order_id, 'placed'))
      return NextResponse.json({ orderNumber: order.order_number, total: Number(order.total), currency: 'INR', paymentMethod: 'cod' }, { status: 201 })
    }

    savedOrderId = order.order_id
    const { data: attempts, error: attemptError } = await service.rpc('begin_account_payment', {
      p_user_id: profile.user_id, p_order_id: order.order_id, p_request_id: idempotencyKey,
    })
    if (attemptError || !attempts?.[0]) throw new Error(attemptError?.message ?? 'Could not start payment attempt')
    const attempt = attempts[0]
    let razorpayOrder: RazorpayOrder
    const isNewPaymentOrder = !attempt.razorpay_order_id
    if (attempt.razorpay_order_id) {
      razorpayOrder = await razorpayRequest<RazorpayOrder>(`orders/${attempt.razorpay_order_id}`)
      if (razorpayOrder.status === 'paid') {
        await settleCapturedPayment(profile.user_id, { id: order.order_id, total: Number(order.total), razorpay_order_id: razorpayOrder.id })
        return NextResponse.json({ error: `Order ${order.order_number} has already been paid. Check your order history.`, code: 'order_paid', orderId: order.order_id }, { status: 409 })
      }
    } else {
      razorpayOrder = await razorpayRequest<RazorpayOrder>('orders', {
        method: 'POST',
        body: JSON.stringify({
          amount: Math.round(Number(order.total) * 100), currency: 'INR',
          receipt: String(order.order_number).slice(0, 40),
          notes: { order_id: order.order_id, user_id: profile.user_id, attempt_id: attempt.attempt_id },
        }),
      })
      const { error: attachError } = await service.rpc('attach_account_payment_session', {
        p_user_id: profile.user_id, p_order_id: order.order_id,
        p_attempt_id: attempt.attempt_id, p_session_id: razorpayOrder.id,
      })
      if (attachError) throw new Error(attachError.message)
    }
    const { keyId } = getRazorpayCredentials()
    return NextResponse.json({
      keyId, razorpayOrderId: razorpayOrder.id, amount: razorpayOrder.amount,
      currency: razorpayOrder.currency, orderNumber: order.order_number, orderId: order.order_id,
      customer: { name: String(customer.name), email, phone },
    }, { status: isNewPaymentOrder ? 201 : 200 })
  } catch (cause) {
    log.error('checkout.razorpay_failed', cause)
    return NextResponse.json({ error: 'Secure payment checkout could not be started. Please try again shortly.', ...(savedOrderId ? { orderId: savedOrderId } : {}) }, { status: 503 })
  }
})

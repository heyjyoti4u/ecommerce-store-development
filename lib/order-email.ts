import { getSupabaseServiceClient } from '@/lib/razorpay-server'
import { siteUrl } from '@/lib/site'
import { log } from '@/lib/logger'

const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
const rupees = (value: unknown) => `₹${Number(value).toLocaleString('en-IN')}`

/**
 * Emails the customer a copy of their order through Resend. Off until RESEND_API_KEY and
 * ORDER_EMAIL_FROM are set. Safe to repeat: Resend drops a second send with the same key.
 */
export async function sendOrderEmail(orderId: string, kind: 'placed' | 'paid') {
  const key = process.env.RESEND_API_KEY
  const from = process.env.ORDER_EMAIL_FROM
  if (!key || !from) return
  const { data: order, error } = await getSupabaseServiceClient().from('orders')
    .select('order_number,total,shipping,customer_profiles(email,full_name),order_items(product_name,size,color,quantity,line_total)')
    .eq('id', orderId).maybeSingle()
  if (error) throw new Error(error.message)
  const customer = order?.customer_profiles as unknown as { email?: string; full_name?: string } | null
  if (!order || !customer?.email) return
  const rows = (order.order_items ?? []).map((item: any) => `<tr><td>${escape(item.product_name)} ${escape([item.color, item.size].filter(Boolean).join(' / '))} × ${Number(item.quantity)}</td><td align="right">${rupees(item.line_total)}</td></tr>`).join('')
  const heading = kind === 'paid' ? 'Payment received. Your order is confirmed.' : 'Your order is in.'
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'idempotency-key': `order-${kind}-${orderId}` },
    body: JSON.stringify({
      from, to: [customer.email], subject: `ORO order ${order.order_number}`,
      html: `<h2>${heading}</h2><p>Hello ${escape(customer.full_name || 'there')}, here is your order <b>${escape(order.order_number)}</b>.</p><table width="100%" cellpadding="6">${rows}<tr><td>Delivery</td><td align="right">${rupees(order.shipping)}</td></tr><tr><td><b>Total</b></td><td align="right"><b>${rupees(order.total)}</b></td></tr></table><p><a href="${siteUrl}/account">View your order</a></p>`,
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) log.warn('email.failed', `Resend answered ${response.status}`, { orderId })
}

import Link from 'next/link'
import StoreHeader from '@/components/store-header'
import { formatPrice } from '@/lib/store-products'

export default async function OrderConfirmationPage({ searchParams }: { searchParams: Promise<{ order?: string; total?: string; paid?: string; cod?: string }> }) {
  const { order, total, paid, cod } = await searchParams
  // Opened directly, without an order: do not claim that one was placed.
  if (!order) return <><StoreHeader /><main className="store-page confirmation-page">
    <h1>No order to show.</h1>
    <p>Your placed orders are listed in your account.</p>
    <Link href="/account" className="button-dark">View your orders</Link>
  </main></>

  return <><StoreHeader /><main className="store-page confirmation-page">
    <span className="confirmation-check" aria-hidden="true">✓</span>
    <span className="section-kicker">{paid === '1' ? 'Payment received' : 'Thank you for choosing ORO'}</span>
    <h1>{paid === '1' ? 'Your order is confirmed.' : 'Your order is in.'}</h1>
    <p>We’ve received your order{order ? ` ${order}` : ''}. Our team will contact you shortly to confirm delivery details.</p>
    {total && Number.isFinite(Number(total)) && <p className="confirmation-total">Order total · {formatPrice(Number(total))} · {paid === '1' ? 'Paid online' : 'Cash on delivery'}</p>}
    {cod === '1' && order && <section className="detail-offers"><h2>Confirm your COD order on WhatsApp</h2><p>Send us a WhatsApp message to confirm that you want this order delivered. Our team will verify it before processing.</p><a className="button-dark" href={'https://wa.me/918144850416?text='+encodeURIComponent('Hello ORO, I confirm my Cash on Delivery order '+order+'. Please proceed with delivery.')} target="_blank" rel="noreferrer">Confirm order on WhatsApp</a></section>}
    <Link href="/account" className="button-dark">View your order</Link>
  </main></>
}

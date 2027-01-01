import Link from 'next/link'
import StoreHeader from '@/components/store-header'
import { pageMetadata } from '@/lib/seo'
import { supportEmail, supportWhatsApp } from '@/lib/site'

export const metadata = pageMetadata({ title: 'Contact us — ORO', description: 'Reach the ORO team about an order, a return or a product.', path: '/contact' })

export default function ContactPage() {
  const chat = `https://wa.me/${supportWhatsApp}?text=${encodeURIComponent('Hello ORO, I need help with ')}`
  return <><StoreHeader /><main className="editorial-page help-page"><span className="section-kicker">Here to help</span><h1>Contact us.</h1>
    <section><h2>WhatsApp</h2><p>The quickest way to reach us: +91 {supportWhatsApp.slice(2)}. Keep your order number handy.</p><a className="button-dark" href={chat} target="_blank" rel="noreferrer">Chat on WhatsApp</a></section>
    {supportEmail && <section><h2>Email</h2><p><a href={`mailto:${supportEmail}`}>{supportEmail}</a></p></section>}
    <section><h2>Orders and returns</h2><p>Track or cancel an order from <Link href="/account">your account</Link>. For returns, see our <Link href="/refund-policy">refund policy</Link>.</p></section>
  </main></>
}

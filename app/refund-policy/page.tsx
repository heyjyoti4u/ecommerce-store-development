import Link from 'next/link'
import StoreHeader from '@/components/store-header'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata({ title: 'Refund and cancellation policy — ORO', description: 'Cancelling an ORO order, 7-day returns and refunds.', path: '/refund-policy' })

export default function RefundPolicyPage() {
  return <><StoreHeader /><main className="editorial-page help-page"><span className="section-kicker">Here to help</span><h1>Refund and cancellation policy.</h1><section><h2>Cancellation</h2><p>You can cancel from your account page before the order ships.</p></section><section><h2>Returns</h2><p>Get in touch within seven days of delivery to return eligible unworn items in original condition.</p></section><section><h2>Refunds</h2><p>A cancelled prepaid order is refunded to the original payment method. For returns and cash-on-delivery orders, we will arrange the refund with you once the return is approved.</p></section><section><h2>Contact</h2><p><Link href="/contact">Contact us</Link>.</p></section></main></>
}

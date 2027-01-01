import Link from 'next/link'
import StoreHeader from '@/components/store-header'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata({ title: 'Terms of service — ORO', description: 'The terms that apply to shopping with ORO.', path: '/terms' })

export default function TermsPage() {
  return <><StoreHeader /><main className="editorial-page help-page"><span className="section-kicker">Here to help</span><h1>Terms of service.</h1><section><h2>Orders</h2><p>Prices are in Indian rupees. An order depends on stock being available. We may cancel an order we cannot fulfil, and refund anything you paid for it.</p></section><section><h2>Payment</h2><p>You can pay online through Razorpay or by cash on delivery where offered. An online order left unpaid may be cancelled after 24 hours.</p></section><section><h2>Delivery</h2><p>Orders of ₹699 or more ship free; below that a ₹150 fee applies. Delivery estimates are confirmed after you order.</p></section><section><h2>Returns</h2><p>Returns and refunds follow our refund policy.</p></section><section><h2>Your account</h2><p>Keep your sign-in details private and your delivery information accurate.</p></section><section><h2>Contact</h2><p><Link href="/contact">Contact us</Link>.</p></section></main></>
}

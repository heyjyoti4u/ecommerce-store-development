import Link from 'next/link'
import StoreHeader from '@/components/store-header'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata({ title: 'Privacy policy — ORO', description: 'What ORO collects, why, and who processes it.', path: '/privacy' })

export default function PrivacyPage() {
  return <><StoreHeader /><main className="editorial-page help-page"><span className="section-kicker">Here to help</span><h1>Privacy policy.</h1><section><h2>What we collect</h2><p>Your name, email address, phone number, delivery address, order history, saved wishlist and, if you sign up, your newsletter email.</p></section><section><h2>Why we use it</h2><p>To create your account, deliver and support your orders, send updates about them, and send newsletters you asked for.</p></section><section><h2>Payments</h2><p>Online payments are handled by Razorpay. ORO does not receive or store your card or UPI credentials.</p></section><section><h2>Who processes it</h2><p>Google Firebase (sign-in), Supabase (database), Cloudflare (hosting), Razorpay (payments) and our delivery partners. We do not sell your information.</p></section><section><h2>Your choices</h2><p>You can edit your details on your account page, or ask us to correct or delete your information. Some order records may need to be kept by law.</p></section><section><h2>Contact</h2><p><Link href="/contact">Contact us</Link>.</p></section></main></>
}

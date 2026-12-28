import Link from 'next/link'
import InstallAppButton from '@/components/storefront/install-app-button'

export default function SiteFooter() {
  return (
    <footer className="footer"><div className="footer-top"><div><Link className="footer-brand serif" href="/">ORO</Link><p className="footer-note">Thoughtful clothes and little extras for wherever the day takes you. From India, with a little love.</p><InstallAppButton /></div><div className="footer-col"><h2>Find your way</h2><Link href="/products">Shop all</Link><Link href="/products?category=Clothing">Clothing</Link><Link href="/products?category=Bags">Bags &amp; carry</Link><Link href="/products?category=Accessories">The little extras</Link></div><div className="footer-col"><h2>Here to help</h2><a href="mailto:hello@oro.store">Get in touch</a><Link href="/shipping">Shipping &amp; returns</Link><Link href="/account">Your orders</Link><Link href="/refund-policy">Refunds &amp; cancellation</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></div><div className="footer-col"><h2>About</h2><Link href="/about">Our story</Link><Link href="/sale">Sale</Link></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} ORO STUDIO. MADE TO BE WORN.</span><span>India · INR ₹</span></div></footer>
  )
}

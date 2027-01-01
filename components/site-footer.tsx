import Link from 'next/link'
import InstallAppButton from '@/components/storefront/install-app-button'

export default function SiteFooter() {
  return (
    <footer className="footer">
      <div className="footer-top">
        <div className="footer-brandblock">
          <div className="footer-brandrow">
            <Link className="footer-brand serif" href="/">ORO</Link>
            <InstallAppButton />
          </div>
          <p className="footer-note">Thoughtful clothes and little extras for wherever the day takes you. From India, with a little love.</p>
        </div>
        <div className="footer-left">
          <Link href="/products">Shop all</Link>
          <Link href="/products?category=Clothing">Clothing</Link>
          <Link href="/about">Our story</Link>
          <Link href="/products?category=Bags">Bags &amp; carry</Link>
        </div>
        <div className="footer-right">
          <Link href="/contact">Contact us</Link>
          <Link href="/privacy-terms">Privacy &amp; Terms</Link>
          <Link href="/refund-policy">Refunds &amp; cancellation</Link>
        </div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} ORO STUDIO. MADE TO BE WORN.</span><span>India · INR ₹</span></div>
    </footer>
  )
}

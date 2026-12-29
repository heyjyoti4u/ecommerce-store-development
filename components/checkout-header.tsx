import Link from 'next/link'
import { ArrowLeft, Lock } from 'lucide-react'

// Checkout keeps a single way out, so there is no menu or bag to distract from paying.
export default function CheckoutHeader() {
  return <header className="checkout-header">
    <Link className="checkout-header-back" href="/products"><ArrowLeft size={16} aria-hidden /><span>Back to products</span></Link>
    <span className="checkout-header-brand">ORO</span>
    <span className="checkout-header-secure"><Lock size={13} aria-hidden /><span>Secure checkout</span></span>
  </header>
}

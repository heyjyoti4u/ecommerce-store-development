'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Heart, Home, LayoutGrid, ShoppingBag, Tag } from 'lucide-react'
import { useCart } from '@/components/storefront/cart-store'
import { FREE_GIFT_THRESHOLD, FREE_SHIPPING_THRESHOLD } from '@/lib/promotions'
import { formatPrice } from '@/lib/store-products'

const tabs = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/products', label: 'Shop', icon: LayoutGrid },
  { href: '/sale', label: 'Sale', icon: Tag },
  { href: '/wishlist', label: 'Wishlist', icon: Heart },
]

/** Thumb-reach navigation on phones and tablets, with the next reward the bag can unlock. */
export default function MobileBar() {
  const path = usePathname()
  const { items, subtotal, openDrawer } = useCart()
  // Checkout has no distractions, and a product page has its own buy bar.
  if (path.startsWith('/checkout') || /^\/products\/./.test(path)) return null
  const count = items.reduce((sum, line) => sum + line.quantity, 0)
  const nudge = !count || path === '/cart' ? ''
    : subtotal < FREE_SHIPPING_THRESHOLD ? `Add ${formatPrice(FREE_SHIPPING_THRESHOLD - subtotal)} for free shipping`
    : subtotal < FREE_GIFT_THRESHOLD ? `Add ${formatPrice(FREE_GIFT_THRESHOLD - subtotal)} for a free gift`
    : 'Free shipping and a free gift unlocked'

  return <nav className="tab-bar" aria-label="Quick navigation">
    {nudge && <button type="button" className="tab-nudge" onClick={openDrawer}><span>{nudge}</span><u>View bag</u></button>}
    <div>
      {tabs.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}><Icon size={20} /><span>{label}</span></Link>)}
      <button type="button" onClick={openDrawer}><ShoppingBag size={20} /><span>Bag</span>{count > 0 && <b key={count}>{count}</b>}</button>
    </div>
  </nav>
}

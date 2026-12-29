'use client'

import Link from 'next/link'
import Image from 'next/image'
import StoreHeader from '@/components/store-header'
import { cartKey, useCart } from '@/components/storefront/cart-store'
import { formatPrice, getProductImages } from '@/lib/store-products'
import CartRewards from '@/components/storefront/cart-rewards'
import { shippingFor } from '@/lib/promotions'
import { ShoppingBag } from 'lucide-react'
import { confirmRemoveFromBag } from '@/lib/confirm'
import EmptyState from '@/components/empty-state'
import { LinesSkeleton } from '@/components/skeleton'

export default function CartPage() {
  const { hydrated, items, subtotal, setQuantity, remove, selectedGift } = useCart()
  const shipping = shippingFor(subtotal)
  return <><StoreHeader /><main className="store-page narrow-page cart-page"><div className="store-breadcrumb"><Link href="/">Home</Link><span>/</span> Your bag</div><div className="store-page-heading"><span className="section-kicker">A few good things</span><h1 className="section-title">Your bag.</h1></div>{!hydrated ? <LinesSkeleton rows={2} label="Loading your bag" /> : items.length === 0 ? <EmptyState icon={<ShoppingBag size={22} />} title="Your bag is empty" text="Add a piece you love and it will show up here." action={{ label: 'Explore the collection', href: '/products' }} secondary={{ label: 'See what is on sale', href: '/sale' }} /> : <div className="cart-layout"><section className="cart-items" aria-label="Items in your bag">{items.map((line) => <article className="cart-page-line" key={cartKey(line)}><Image src={getProductImages(line.product, line.color)[0] ?? line.product.image} alt={line.product.alt} width={130} height={160} /><div className="cart-page-info"><Link href={`/products/${line.product.id}`} className="product-name">{line.product.name}</Link><p>{[line.color, line.size].filter(Boolean).join(' · ')}</p><div className="quantity-control"><button type="button" aria-label={`Decrease ${line.product.name}`} onClick={async () => { if (line.quantity > 1 || await confirmRemoveFromBag(line.product.name)) setQuantity(cartKey(line), line.quantity - 1) }}>−</button><span>{line.quantity}</span><button type="button" aria-label={`Increase ${line.product.name}`} onClick={() => setQuantity(cartKey(line), line.quantity + 1)}>+</button></div><button className="remove-link" type="button" onClick={async () => { if (await confirmRemoveFromBag(line.product.name)) remove(cartKey(line)) }}>Remove</button></div><strong>{formatPrice(line.product.price * line.quantity)}</strong></article>)}<CartRewards /></section><aside className="cart-order-summary"><h2>Order summary</h2><div><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div>{selectedGift && <div><span>Free gift · {selectedGift.name}</span><span>FREE</span></div>}<div><span>Shipping</span><span>{shipping ? formatPrice(shipping) : 'Complimentary'}</span></div><div className="cart-grand-total"><strong>Total</strong><strong>{formatPrice(subtotal + shipping)}</strong></div><Link href="/checkout" className="button-dark full-width">Continue to checkout</Link><p>All prices are in INR. Cash on delivery available.</p></aside></div>}</main></>
}

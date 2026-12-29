'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus, ShoppingBag, X } from 'lucide-react'
import { confirmRemoveFromBag } from '@/lib/confirm'
import { useDialogFocus } from '@/components/storefront/use-dialog-focus'
import { cartKey, useCart } from '@/components/storefront/cart-store'
import { formatPrice, getProductImages } from '@/lib/store-products'
import type { Product } from '@/lib/store-products'
import { getVariantStock } from '@/components/storefront/stock'
import CartRewards from '@/components/storefront/cart-rewards'
import WishlistButton from '@/components/storefront/wishlist-button'
import { FREE_SHIPPING_THRESHOLD, shippingFor } from '@/lib/promotions'

export default function CartDrawer() {
  const { items, count, subtotal, drawerOpen, closeDrawer, setQuantity, remove, selectedGift, add } = useCart()
  const recommendationSlider = useRef<HTMLDivElement>(null)
  const [recommendations, setRecommendations] = useState<Product[]>([])
  const shipping = shippingFor(subtotal)
  const dialogRef = useRef<HTMLElement>(null)
  useDialogFocus(dialogRef, drawerOpen)
  // Refetch suggestions when the set of products changes, not on every quantity change.
  const excluded = [...new Set(items.map((item) => item.product.id))].sort().join(',')

  useEffect(() => {
    if (!drawerOpen || !excluded) {
      setRecommendations([])
      return
    }

    const controller = new AbortController()
    fetch('/api/products/recommendations?exclude=' + encodeURIComponent(excluded), {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Could not load recommendations')))
      .then((data: { products?: Product[] }) => setRecommendations(data.products ?? []))
      .catch((error) => {
        if (error.name !== 'AbortError') setRecommendations([])
      })

    return () => controller.abort()
  }, [drawerOpen, excluded])

  useEffect(() => {
    if (!drawerOpen) return
    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeDrawer()
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [drawerOpen, closeDrawer])

  const scrollRecommendations = (direction: number) => recommendationSlider.current?.scrollBy({ left: direction * 220, behavior: 'smooth' })

  if (!drawerOpen) return null

  return (
    <div className="overlay cart-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDrawer() }}>
      <aside ref={dialogRef} tabIndex={-1} className="drawer" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title">
        <div className="drawer-head">
          <h2 id="cart-drawer-title">Your bag <span className="cart-drawer-count">({count})</span></h2>
          <button className="close-button" type="button" aria-label="Close bag" onClick={closeDrawer}><X size={18} /></button>
        </div>
        {items.length === 0 ? (
          <div className="cart-drawer-empty">
            <ShoppingBag size={25} strokeWidth={1.2} />
            <h3>Your bag is empty.</h3>
            <p>Find a few good things for everyday.</p>
            <Link className="button-dark" href="/products" onClick={closeDrawer}>Shop the collection</Link>
          </div>
        ) : (
          <>
            <div className="drawer-body">
              {items.map((item) => (
                <article className="cart-line" key={cartKey(item)}>
                  <img src={getProductImages(item.product, item.color)[0] ?? item.product.image} alt={item.product.alt} loading="lazy" decoding="async" />
                  <div className="cart-line-details">
                    <h3>{item.product.name}</h3>
                    <p>{[item.color, item.size].filter(Boolean).join(' · ')}</p>
                    <div className="quantity-control" aria-label={'Quantity for ' + item.product.name}>
                      <button type="button" aria-label={'Decrease ' + item.product.name + ' quantity'} onClick={async () => { if (item.quantity > 1 || await confirmRemoveFromBag(item.product.name)) setQuantity(cartKey(item), item.quantity - 1) }}><Minus size={12} /></button>
                      <span>{item.quantity}</span>
                      <button type="button" aria-label={'Increase ' + item.product.name + ' quantity'} disabled={getVariantStock(item.product, item.size, item.color) !== null && item.quantity >= Math.min(10, getVariantStock(item.product, item.size, item.color) ?? 0)} onClick={() => setQuantity(cartKey(item), item.quantity + 1)}><Plus size={12} /></button>
                    </div>
                    {getVariantStock(item.product, item.size, item.color) === 0 && <small className="cell-sub" role="status">Out of stock — remove this item to continue</small>}
                    <div className="cart-line-actions">
                      <button className="remove-link" type="button" onClick={async () => { if (await confirmRemoveFromBag(item.product.name)) remove(cartKey(item)) }}>Remove</button>
                      <WishlistButton productId={item.product.id} className="cart-line-wishlist" showLabel />
                    </div>
                  </div>
                  <span className="cart-line-price">{formatPrice(item.product.price * item.quantity)}</span>
                </article>
              ))}
              <CartRewards compact />

              {recommendations.length > 0 && (
                <section className="cart-recommendations" aria-label="You may also like">
                  <div className="cart-recommendations-heading">
                    <div><span className="section-kicker">Considered additions</span><h3>You may also like</h3></div>
                    <div className="cart-recommendation-arrows">
                      <button type="button" aria-label="Previous recommendations" onClick={() => scrollRecommendations(-1)}><ChevronLeft size={15} /></button>
                      <button type="button" aria-label="Next recommendations" onClick={() => scrollRecommendations(1)}><ChevronRight size={15} /></button>
                    </div>
                  </div>
                  <div className="cart-recommendation-slider" ref={recommendationSlider}>
                    {recommendations.map((product) => (
                      <article className="cart-recommendation-card" key={product.id}>
                        <Link href={'/products/' + product.id} onClick={closeDrawer}>
                          <img src={product.image} alt={product.alt} loading="lazy" decoding="async" />
                        </Link>
                        <div className="cart-recommendation-info">
                          <div><h4>{product.name}</h4><p>{formatPrice(product.price)}</p></div>
                          <button type="button" onClick={() => add(product, product.sizes[0] ?? '', product.colors[0] ?? '', 1)}>Add +</button>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </div>
            <div className="cart-summary">
              <div className="cart-subtotal"><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></div>
              {selectedGift && <p className="cart-gift-summary"><span>{selectedGift.name}</span><strong>FREE</strong></p>}
              <p className="cart-shipping">{shipping === 0 ? 'Complimentary shipping included.' : 'Shipping ' + formatPrice(shipping) + ' · Free over ' + formatPrice(FREE_SHIPPING_THRESHOLD)}</p>
              <Link className="button-dark full-width" href="/checkout" onClick={closeDrawer}>Continue to checkout</Link>
              <Link className="cart-drawer-view-bag" href="/cart" onClick={closeDrawer}>View bag</Link>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}

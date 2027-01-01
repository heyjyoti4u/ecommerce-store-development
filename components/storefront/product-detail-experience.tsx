'use client'

import AddToBagButton from '@/components/motion/add-to-bag-button'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Truck, RotateCcw, ShieldCheck, Gift } from 'lucide-react'
import type { Product } from '@/lib/store-products'
import { formatPrice, getProductImages } from '@/lib/store-products'
import { useCart } from '@/components/storefront/cart-store'
import ProductCard from '@/components/storefront/product-card'
import WishlistButton from '@/components/storefront/wishlist-button'
import { getVariantStock } from '@/components/storefront/stock'
import { firstAvailableVariant } from '@/lib/cart'
import { discountPercent, FREE_GIFT_THRESHOLD, freeGifts } from '@/lib/promotions'
import { getColorSwatch } from '@/lib/color-swatches'

export default function ProductDetailExperience({ product, recommendations }: { product: Product; recommendations: Product[] }) {
  const [color, setColor] = useState(() => firstAvailableVariant(product).color)
  const [size, setSize] = useState(() => firstAvailableVariant(product).size)
  const [activeImage, setActiveImage] = useState(0)
  const touchStart = useRef(0)
  const { add, openDrawer } = useCart()
  // The buy bar (phones and tablets) appears while the main button is off screen.
  const actions = useRef<HTMLDivElement>(null)
  const [barShown, setBarShown] = useState(false)
  useEffect(() => {
    if (!actions.current) return
    const watch = new IntersectionObserver(([entry]) => setBarShown(!entry.isIntersecting))
    watch.observe(actions.current)
    return () => watch.disconnect()
  }, [])
  const images = getProductImages(product, color)
  const hasColors = product.colors.length > 0
  const hasSizes = product.sizes.length > 0
  const variantStock = getVariantStock(product, size, color)
  const salePercent = discountPercent(product.price, product.oldPrice)
  const canAddToBag = (!hasColors || Boolean(color)) && (!hasSizes || Boolean(size)) && (variantStock === null || variantStock > 0)
  const imageIndex = Math.min(activeImage, Math.max(images.length - 1, 0))

  function selectColor(value: string) {
    setColor(value)
    setActiveImage(0)
  }

  return <>
    <div className="pdp">
      <div className="pdp-gallery">
        <div className="pdp-stage"
          onTouchStart={(event) => { touchStart.current = event.touches[0].clientX }}
          onTouchEnd={(event) => {
            const moved = event.changedTouches[0].clientX - touchStart.current
            if (Math.abs(moved) > 45) setActiveImage(Math.min(images.length - 1, Math.max(0, imageIndex + (moved < 0 ? 1 : -1))))
          }}>
          <img src={images[imageIndex] ?? product.image} alt={product.alt || product.name} width={880} height={1100} fetchPriority="high" />
        </div>
        {images.length > 1 && <div className="pdp-dots" role="group" aria-label="Product photos">
          {images.map((image, index) => <button type="button" key={`${image}-${index}`} className={imageIndex === index ? 'is-active' : ''} aria-label={`View product photo ${index + 1}`} aria-pressed={imageIndex === index} onClick={() => setActiveImage(index)}><img src={image} alt="" loading="lazy" /></button>)}
        </div>}
      </div>

      <section className="product-detail-copy">
        <nav className="store-breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/products">Shop</Link><span>/</span><Link href={`/products?category=${product.category}`}>{product.category}</Link></nav>
        {product.badge && <span className="pdp-tag">{product.badge}</span>}
        <h1>{product.name}</h1>
        <p className={`detail-price ${salePercent > 0 ? 'price-on-sale' : ''}`}>{formatPrice(product.price)}{product.oldPrice && <s>{formatPrice(product.oldPrice)}</s>}{salePercent > 0 && <span className="detail-discount-label">{salePercent}% OFF</span>}</p>
        <p className="detail-description">{product.description}</p>

        <div className="product-options">
          {product.colors.length > 0 && <>
            <span className="option-label">{color || 'Choose a colour'}</span>
            <div className="option-row" role="group" aria-label="Choose a colour">
              {product.colors.map((value) => <button key={value} type="button" className={`pdp-swatch ${color === value ? 'is-selected' : ''}`} aria-label={value} title={value} aria-pressed={color === value} onClick={() => selectColor(value)}><i style={{ background: getColorSwatch(value) }} /></button>)}
            </div>
          </>}
          {product.sizes.length > 0 && <>
            <span className="option-label option-label-spaced">Size · {size || 'Choose a size'}</span>
            <div className="option-row" role="group" aria-label="Choose a size">
              {product.sizes.map((value) => <button key={value} className={`option-button ${size === value ? 'selected' : ''}`} type="button" aria-pressed={size === value} onClick={() => setSize(value)}>{value}</button>)}
            </div>
          </>}
        </div>

        {variantStock === 0 && <p className="detail-note" role="status">This variant is currently out of stock.</p>}
        <div className="pdp-actions" ref={actions}>
          <AddToBagButton className="button-dark detail-add" disabled={!canAddToBag} onAdd={() => add(product, size, color)} onDone={openDrawer}>Add to bag</AddToBagButton>
          <WishlistButton productId={product.id} className="pdp-heart" />
        </div>
        <ul className="pdp-assurances">
          <li><Truck size={16} /> Free shipping from ₹699</li>
          <li><RotateCcw size={16} /> 7-day returns</li>
          <li><ShieldCheck size={16} /> Cash on delivery available</li>
        </ul>
      </section>
    </div>

    {barShown && <div className="buy-bar">
      <div><strong>{formatPrice(product.price)}{product.oldPrice && <s>{formatPrice(product.oldPrice)}</s>}</strong><small>{[color, size].filter(Boolean).join(' · ') || product.name}</small></div>
      <AddToBagButton className="button-dark" disabled={!canAddToBag} onAdd={() => add(product, size, color)} onDone={openDrawer}>{variantStock === 0 ? 'Out of stock' : 'Add to bag'}</AddToBagButton>
    </div>}

    <section className="product-detail-lower" aria-label="Product information">
      {product.sizeChart?.length ? <details className="detail-size-guide detail-wide-accordion">
        <summary><span>Size guide</span><span className="size-guide-unit">Garment measurements · inches & cm</span></summary>
        <div className="size-guide-content">
          <p className="size-guide-note">Find your best fit using the measurements below. Each cell shows inches first, followed by centimetres.</p>
          <div className="size-guide-table-wrap"><table className="size-guide-table">
            <thead><tr><th scope="col">Size</th><th scope="col">Chest<span>in / cm</span></th><th scope="col">Waist<span>in / cm</span></th><th scope="col">Hip<span>in / cm</span></th><th scope="col">Shoulder<span>in / cm</span></th><th scope="col">Length<span>in / cm</span></th></tr></thead>
            <tbody>{product.sizeChart.map((row) => <tr key={row.size}><th scope="row">{row.size}</th>{([row.chest, row.waist, row.hip, row.shoulder, row.length]).map((value, index) => <td key={index}>{value ? <><strong>{value.toFixed(1)}</strong><span>{(value * 2.54).toFixed(1)} cm</span></> : <span className="size-guide-unavailable">—</span>}</td>)}</tr>)}</tbody>
          </table></div>
          <p className="size-guide-footnote">Conversion: 1 inch = 2.54 cm. Measurements may vary slightly between garments.</p>
        </div>
      </details> : null}

      {(product.fitType || product.fabric || product.fabricGsm) && <details className="product-info-accordion" open>
        <summary><span>Fit & fabric</span><span className="info-accordion-hint">Product details</span></summary>
        <div className="product-info-accordion-content"><p>{[product.fitType ? 'Fit: ' + product.fitType : '', product.fabric ? 'Fabric: ' + product.fabric : '', product.fabricGsm ? product.fabricGsm + ' GSM' : ''].filter(Boolean).join(' · ')}</p></div>
      </details>}

      <h2 className="sr-only">Delivery, returns and payment</h2>
      <div className="product-service-grid">
        <article className="product-service-card"><Truck size={19}/><div><h3>Shipping & delivery</h3><p>Complimentary shipping on orders of ₹699 or more. Delivery estimates are confirmed after you order.</p></div></article>
        <article className="product-service-card"><RotateCcw size={19}/><div><h3>Returns & exchanges</h3><p>Eligible unworn items can be returned within 7 days of delivery. Contact us to get started.</p></div></article>
        <article className="product-service-card"><ShieldCheck size={19}/><div><h3>Secure checkout</h3><p>Secure online payments and cash on delivery are available at checkout.</p></div></article>
      </div>

      <section className="detail-offers detail-wide-offers" aria-label="Current offers">
        <div className="detail-offer-heading"><span className="section-kicker"><Gift size={13}/> A little something extra</span><span>Complimentary gift on ₹{FREE_GIFT_THRESHOLD}+</span></div>
        <p>Choose one of four little extras when your bag reaches {formatPrice(FREE_GIFT_THRESHOLD)}.</p>
        <div className="detail-gift-preview">{freeGifts.map((gift) => <div className="detail-gift-preview-item" key={gift.id}><img loading="lazy" decoding="async" src={gift.image} alt={gift.alt}/><span>{gift.name}</span></div>)}</div>
      </section>
      <p className="product-contact-line">Need a hand? <a href="/contact">Talk to our team</a></p>
    </section>

    {recommendations.length > 0 && <section className="product-recommendations" aria-labelledby="recommendations-title">
      <div className="section-head"><div><span className="section-kicker">Keep looking</span><h2 className="section-title" id="recommendations-title">More things you might like.</h2></div></div>
      <div className="product-grid">{recommendations.map((item) => <ProductCard key={item.id} product={item}/>)}</div>
    </section>}
  </>
}

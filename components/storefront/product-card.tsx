'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import type { Product } from '@/lib/store-products'
import { formatPrice, getProductImages } from '@/lib/store-products'
import ProductQuickView from '@/components/storefront/product-quick-view'
import WishlistButton from '@/components/storefront/wishlist-button'
import { discountPercent } from '@/lib/promotions'
import { getColorSwatch } from '@/lib/color-swatches'

export default function ProductCard({ product }: { product: Product }) {
  const [color, setColor] = useState(product.colors[0] ?? '')
  const [quickView, setQuickView] = useState(false)
  const images = getProductImages(product, color)
  const salePercent = discountPercent(product.price, product.oldPrice)

  return <>
    <article className="product-card">
      <div className="product-photo-wrap">
        <Link className="product-photo" href={`/products/${product.id}`} prefetch aria-label={color ? `View ${product.name} in ${color}` : `View ${product.name}`}>
          {salePercent > 0 ? <span className="product-badge sale-badge">SALE · {salePercent}% OFF</span> : product.badge && <span className="product-badge">{product.badge}</span>}
          <img className="product-image-primary" src={images[0] ?? product.image} alt={color ? `${product.name} in ${color}` : product.name} loading="lazy" decoding="async" />
          {images[1] && <img className="product-image-hover" src={images[1]} alt="" aria-hidden="true" loading="lazy" decoding="async" />}
        </Link>
        <WishlistButton productId={product.id} className="product-wishlist" />
        <button className="product-add" type="button" onClick={() => setQuickView(true)} aria-label={`Choose options for ${product.name}`}><Plus size={17} /></button>
      </div>
      <div className="product-info">
        <Link href={`/products/${product.id}`} prefetch>
          <div className="product-name">{product.name}</div>
          <div className="product-category">{product.category}</div>
        </Link>
        <div className={`price ${salePercent > 0 ? 'price-on-sale' : ''}`}>{formatPrice(product.price)}{product.oldPrice && <span className="old-price">{formatPrice(product.oldPrice)}</span>}</div>
      </div>
      <div className="product-card-actions">
        <div className="collection-swatches" role="group" aria-label={`Choose a colour for ${product.name}`}>
          {product.colors.map((shade) => <button key={shade} type="button" className={`color-dot collection-swatch ${color === shade ? 'is-selected' : ''}`} aria-label={shade} aria-pressed={color === shade} title={shade} style={{ background: getColorSwatch(shade) }} onClick={() => setColor(shade)} />)}
          <span className="selected-color-name">{color}</span>
        </div>
      </div>
    </article>
    {quickView && <ProductQuickView product={product} onClose={() => setQuickView(false)} />}
  </>
}

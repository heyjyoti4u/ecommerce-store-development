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
import { isSoldOut } from '@/lib/cart'
import { isBestseller } from '@/lib/filters'

/** Photos already near the tile's shape fill it; wide or square shots stay whole. */
function fit(image: HTMLImageElement | null) {
  if (!image?.naturalHeight) return
  const ratio = image.naturalWidth / image.naturalHeight
  image.classList.toggle('is-fill', ratio > 0.68 && ratio < 0.85)
}

export default function ProductCard({ product, eager = false }: { product: Product; eager?: boolean }) {
  const [color, setColor] = useState(product.colors[0] ?? '')
  const [quickView, setQuickView] = useState(false)
  const images = getProductImages(product, color)
  const salePercent = discountPercent(product.price, product.oldPrice)
  const soldOut = isSoldOut(product)

  return <>
    <article className="product-card">
      <div className="product-photo-wrap">
        <Link className="product-photo" href={`/products/${product.id}`} prefetch aria-label={color ? `View ${product.name} in ${color}` : `View ${product.name}`}>
          <span className="card-badges">
            {soldOut && <span className="product-badge">Sold out</span>}
            {!soldOut && salePercent > 0 && <span className="product-badge sale-badge">{salePercent}% off</span>}
            {!soldOut && salePercent === 0 && product.badge && !isBestseller(product) && <span className="product-badge">{product.badge}</span>}
          </span>
          {isBestseller(product) && <span className="product-badge bestseller-badge">Best seller</span>}
          <img ref={fit} onLoad={(event) => fit(event.currentTarget)} className="product-image-primary" src={images[0] ?? product.image} alt={color ? `${product.name} in ${color}` : product.name} width={880} height={1100} loading={eager ? 'eager' : 'lazy'} decoding="async" />
          {images[1] && <img className="product-image-hover" src={images[1]} alt="" aria-hidden="true" loading="lazy" decoding="async" />}
        </Link>
        <button className="product-add" type="button" onClick={() => setQuickView(true)} aria-label={`Choose options for ${product.name}`}><Plus size={17} /></button>
      </div>
      <div className="product-info">
        <Link href={`/products/${product.id}`} prefetch>
          <h3 className="product-name">{product.name}</h3>
          <div className="product-category">{product.category}</div>
        </Link>
        <WishlistButton productId={product.id} className="product-wishlist" />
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

'use client'

import AddToBagButton from '@/components/motion/add-to-bag-button'
import { useEffect, useRef, useState } from 'react'
import { X, ShoppingBag } from 'lucide-react'
import type { Product } from '@/lib/store-products'
import { formatPrice, getProductImages } from '@/lib/store-products'
import { useCart } from '@/components/storefront/cart-store'
import { getVariantStock } from '@/components/storefront/stock'
import { getColorSwatch } from '@/lib/color-swatches'
import { useDialogFocus } from '@/components/storefront/use-dialog-focus'
import { firstAvailableVariant } from '@/lib/cart'

export default function ProductQuickView({ product, onClose }: { product: Product; onClose: () => void }) {
  const [initial] = useState(() => firstAvailableVariant(product))
  const [color, setColor] = useState(initial.color)
  const [size, setSize] = useState(initial.size)
  const dialogRef = useRef<HTMLElement>(null)
  useDialogFocus(dialogRef, true)
  const { add, openDrawer } = useCart()
  const images = getProductImages(product, color)
  const variantStock = getVariantStock(product, size, color)
  const canAddToBag = variantStock === null || variantStock > 0

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', handleKeyDown) }
  }, [onClose])

  return <div className="quick-view-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section ref={dialogRef} tabIndex={-1} className="quick-view-modal" role="dialog" aria-modal="true" aria-labelledby="quick-view-title">
      <button className="quick-view-close" type="button" aria-label="Close quick view" onClick={onClose}><X size={20} /></button>
      <div className="quick-view-image"><img src={images[0] ?? product.image} alt={product.alt} /></div>
      <div className="quick-view-content">
        <span className="section-kicker">{product.category} · ORO everyday</span>
        <h2 id="quick-view-title">{product.name}</h2>
        <p className="quick-view-price">{formatPrice(product.price)} {product.oldPrice && <s>{formatPrice(product.oldPrice)}</s>}</p>
        <p className="quick-view-description">{product.description}</p>

        {product.colors.length > 0 && <div className="quick-view-option">
          <span className="option-label">Colour · {color}</span>
          <div className="option-row">
            {product.colors.map((value) => <button key={value} type="button" className={`color-dot detail-color-swatch ${color === value ? 'is-selected' : ''}`} style={{ backgroundColor: getColorSwatch(value) }} aria-label={value} aria-pressed={color === value} onClick={() => setColor(value)} />)}
          </div>
        </div>}

        {product.sizes.length > 0 && <div className="quick-view-option">
          <span className="option-label">Size · {size}</span>
          <div className="option-row">
            {product.sizes.map((value) => <button key={value} type="button" className={`option-button ${size === value ? 'selected' : ''}`} aria-pressed={size === value} onClick={() => setSize(value)}>{value}</button>)}
          </div>
        </div>}

        {variantStock === 0 && <p className="detail-note" role="status">This variant is currently out of stock.</p>}
        <AddToBagButton className="button-dark full-width detail-add" disabled={!canAddToBag} onAdd={() => add(product, size, color)} onDone={() => { onClose(); openDrawer() }}>
          <ShoppingBag size={15} /> Add to bag
        </AddToBagButton>
        <p className="detail-note">Complimentary shipping at ₹699+ · Cash on delivery available</p>
      </div>
    </section>
  </div>
}

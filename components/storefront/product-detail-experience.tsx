'use client'

import { useEffect, useState } from 'react'
import { ShoppingBag } from 'lucide-react'
import type { Product } from '@/lib/store-products'
import { formatPrice, getProductImages } from '@/lib/store-products'
import { useCart } from '@/components/storefront/cart-store'
import ProductCard from '@/components/storefront/product-card'
import WishlistButton from '@/components/storefront/wishlist-button'
import { getVariantStock } from '@/components/storefront/stock'
import { discountPercent, FREE_GIFT_THRESHOLD, freeGifts } from '@/lib/promotions'
import { getColorSwatch } from '@/lib/color-swatches'

export default function ProductDetailExperience({ product, recommendations }: { product: Product; recommendations: Product[] }) {
  const [color, setColor] = useState(product.colors[0] ?? '')
  const [size, setSize] = useState(product.sizes[0] ?? '')
  const [activeImage, setActiveImage] = useState(0)
  const { add, openDrawer } = useCart()
  const images = getProductImages(product, color)
  const hasColors = product.colors.length > 0
  const hasSizes = product.sizes.length > 0
  const variantStock = getVariantStock(product, size, color)
  const salePercent = discountPercent(product.price, product.oldPrice)
  const canAddToBag = (!hasColors || Boolean(color)) && (!hasSizes || Boolean(size)) && (variantStock === null || variantStock > 0)
  const imageIndex = Math.min(activeImage, Math.max(images.length - 1, 0))

  useEffect(() => {
    setColor(product.colors[0] ?? '')
    setSize(product.sizes[0] ?? '')
    setActiveImage(0)
  }, [product.id, product.colors, product.sizes])

  function selectColor(value: string) {
    setColor(value)
    setActiveImage(0)
  }

  return <>
  <div className="product-detail-layout">
    <div className="detail-gallery">
      <div className="product-detail-image"><img src={images[imageIndex] ?? product.image} alt={product.alt || product.name} /></div>
      {images.length > 1 && <div className="detail-thumbnails" role="group" aria-label="Product photos">
        {images.map((image, index) => <button type="button" key={`${image}-${index}`} className={`detail-thumbnail ${imageIndex === index ? 'is-active' : ''}`} aria-label={`View product photo ${index + 1}`} aria-pressed={imageIndex === index} onClick={() => setActiveImage(index)}><img src={image} alt="" /></button>)}
      </div>}
    </div>
    <section className="product-detail-copy"><span className="section-kicker">{product.category} · ORO everyday</span><h1>{product.name}</h1><p className={`detail-price ${salePercent > 0 ? 'price-on-sale' : ''}`}>{formatPrice(product.price)}{product.oldPrice && <s>{formatPrice(product.oldPrice)}</s>}{salePercent > 0 && <span className="detail-discount-label">{salePercent}% OFF</span>}</p><p className="detail-description">{product.description}</p>{product.badge && <p className="detail-note">{product.badge}</p>}{salePercent > 0 && <p className="detail-sale-note">SALE · You save {formatPrice((product.oldPrice ?? product.price) - product.price)}</p>}<section className="detail-offers" aria-label="Current offers"><div className="detail-offer-heading"><span className="section-kicker">For your bag</span><span>Complimentary shipping · ₹699+</span></div><p>Choose one of four little extras when your bag reaches {formatPrice(FREE_GIFT_THRESHOLD)}.</p><div className="detail-gift-preview">{freeGifts.map((gift) => <div className="detail-gift-preview-item" key={gift.id}><img src={gift.image} alt={gift.alt} /><span>{gift.name}</span></div>)}</div></section><div className="product-options">
      {product.colors.length > 0 && <>
        <span className="option-label">Colour · {color || 'Choose a colour'}</span>
        <div className="option-row" role="group" aria-label="Choose a colour">
          {product.colors.map((value) => <button key={value} type="button" className={`color-dot detail-color-swatch ${color === value ? 'is-selected' : ''}`} style={{ background: getColorSwatch(value) }} aria-label={value} title={value} aria-pressed={color === value} onClick={() => selectColor(value)} />)}
        </div>
      </>}
      {product.sizes.length > 0 && <>
        <span className="option-label option-label-spaced">Size · {size || 'Choose a size'}</span>
        <div className="option-row" role="group" aria-label="Choose a size">
          {product.sizes.map((value) => <button key={value} className={`option-button ${size === value ? 'selected' : ''}`} type="button" aria-pressed={size === value} onClick={() => setSize(value)}>{value}</button>)}
        </div>
      </>}
      {(product.fitType || product.fabric || product.fabricGsm) && <section className="detail-note" aria-label="Fabric and fit details"><strong>Fit & fabric</strong><p>{[product.fitType ? 'Fit: ' + product.fitType : '', product.fabric ? 'Fabric: ' + product.fabric : '', product.fabricGsm ? product.fabricGsm + ' GSM' : ''].filter(Boolean).join(' · ')}</p></section>}
      {product.sizeChart?.length ? <details className="detail-size-guide"><summary>Size guide · inches & cm</summary><p className="detail-note">Measurements are garment measurements. 1 inch = 2.54 cm.</p><div className="table-scroll"><table><thead><tr><th>Size</th>{['chest','waist','hip','shoulder','length'].filter((key)=>product.sizeChart?.some((row)=>Number(row[key as keyof typeof row])>0)).map((key)=><th key={key}>{key[0].toUpperCase()+key.slice(1)} (in / cm)</th>)}</tr></thead><tbody>{product.sizeChart.map((row)=><tr key={row.size}><td>{row.size}</td>{['chest','waist','hip','shoulder','length'].filter((key)=>product.sizeChart?.some((item)=>Number(item[key as keyof typeof item])>0)).map((key)=>{const value=Number(row[key as keyof typeof row]??0);return <td key={key}>{value>0?value.toFixed(1)+' / '+(value*2.54).toFixed(1):'—'}</td>)}</tr>)}</tbody></table></div></details> : null}
      {variantStock === 0 && <p className="detail-note" role="status">This variant is currently out of stock.</p>}
      <div className="detail-purchase-actions">
        <button className="button-dark full-width detail-add" type="button" disabled={!canAddToBag} onClick={() => { add(product, size, color); openDrawer() }}><ShoppingBag size={15} /> Add to bag</button>
        <WishlistButton productId={product.id} className="detail-wishlist detail-wishlist-bar" />
        <p className="detail-note">Complimentary shipping at ₹699+ · Cash on delivery available</p>
      </div>
    </div>
    <section className="product-shipping-info" aria-label="Shipping and returns">
      <h2>Shipping & returns</h2>
      <p>Orders are typically delivered within 7 days of purchase. Orders of ₹699 or more ship free; a ₹150 delivery fee applies to smaller orders. A complimentary gift is available on bags over ₹999. Eligible unworn items can be returned within 7 days of delivery.</p>
      <a href="mailto:hello@oro.store">Questions? Contact us</a>
    </section>
    </section>
  </div>
  {recommendations.length > 0 && <section className="product-recommendations" aria-labelledby="recommendations-title">
    <div className="section-head"><div><span className="section-kicker">Keep looking</span><h2 className="section-title" id="recommendations-title">More things you might like.</h2></div></div>
    <div className="product-grid">{recommendations.map((item) => <ProductCard key={item.id} product={item} />)}</div>
  </section>}
  </>
}

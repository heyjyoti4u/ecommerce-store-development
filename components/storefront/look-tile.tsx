'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ShoppingBag, X } from 'lucide-react'
import type { LookCampaign } from '@/lib/look'
import { formatPrice, type Product } from '@/lib/store-products'
import WishlistButton from '@/components/storefront/wishlist-button'
import { useDialogFocus } from '@/components/storefront/use-dialog-focus'

/** A photo at its own shape, so hotspot percentages land on the same spot however it is cropped. */
function HotspotImage({ look, products, src, cover, onPick }: { look: LookCampaign; products: Product[]; src: string; cover?: boolean; onPick: (id: string) => void }) {
  const [ratio, setRatio] = useState(0)
  const measure = (image: HTMLImageElement | null) => { if (image?.naturalHeight) setRatio(image.naturalWidth / image.naturalHeight) }
  return <div className={cover ? 'look-cover' : 'look-whole'} style={{ '--ratio': ratio || 0.8 } as React.CSSProperties}>
    <img ref={measure} onLoad={(event) => measure(event.currentTarget)} src={src} alt={look.title || 'Shop the look'} loading="lazy" />
    {look.image && ratio > 0 && look.hotspots.map((spot) => {
      const product = products.find((item) => item.id === spot.productId)
      return product && <button key={spot.productId} type="button" className="look-spot" style={{ left: `${spot.x}%`, top: `${spot.y}%` }} aria-label={`See ${product.name}`} onClick={() => onPick(product.id)} />
    })}
  </div>
}

export default function LookTile({ look, products }: { look: LookCampaign; products: Product[] }) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState('')
  const drawer = useRef<HTMLDivElement>(null)
  useDialogFocus(drawer, open)
  const featured = look.productIds.flatMap((id) => products.find((product) => product.id === id) ?? [])
  const still = look.image || featured[0]?.image || ''
  const show = (id = '') => { setPicked(id); setOpen(true) }

  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', close)
    if (picked) drawer.current?.querySelector(`[data-product="${CSS.escape(picked)}"]`)?.scrollIntoView({ block: 'nearest' })
    return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', close) }
  }, [open, picked])

  return <div className={`look-tile is-${look.side}`}>
    <div className="look-media">
      {look.video
        ? <video src={look.video} poster={look.image || undefined} autoPlay muted loop playsInline />
        : still && <HotspotImage look={look} products={featured} src={still} cover onPick={show} />}
    </div>
    <div className="look-copy">
      {look.title && <h3>{look.title}</h3>}
      {look.body && <p>{look.body}</p>}
      {featured.length > 0 && <button type="button" className="look-open" onClick={() => show()}><ShoppingBag size={15} /> Shop the look</button>}
    </div>

    {open && createPortal(<div className="look-layer">
      <button type="button" className="look-scrim" aria-label="Close" tabIndex={-1} onClick={() => setOpen(false)} />
      <div className="look-drawer" role="dialog" aria-modal="true" aria-label={look.title || 'Shop the look'} tabIndex={-1} ref={drawer}>
        <header><h2>{look.title || 'Shop the look'}</h2><button type="button" aria-label="Close" onClick={() => setOpen(false)}><X size={22} /></button></header>
        <div className="look-body">
          <div className="look-photo">
            {look.image || !look.video ? still && <HotspotImage look={look} products={featured} src={still} onPick={setPicked} /> : <video src={look.video} autoPlay muted loop playsInline controls />}
          </div>
          <ul className="look-products">
            {featured.map((product) => <li key={product.id} data-product={product.id} className={picked === product.id ? 'is-picked' : ''}>
              <Link href={`/products/${product.id}`} onClick={() => setOpen(false)}>
                <img src={product.image} alt={product.alt || product.name} loading="lazy" />
                <span>{product.name}</span>
                <strong>{formatPrice(product.price)}{product.oldPrice && <s>{formatPrice(product.oldPrice)}</s>}</strong>
              </Link>
              <WishlistButton productId={product.id} className="look-wishlist" />
            </li>)}
          </ul>
        </div>
      </div>
    </div>, document.body)}
  </div>
}

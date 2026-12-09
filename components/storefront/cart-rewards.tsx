'use client'

import Image from 'next/image'
import { Check, ChevronLeft, ChevronRight, LockKeyhole } from 'lucide-react'
import { useRef } from 'react'
import { FREE_GIFT_THRESHOLD, FREE_SHIPPING_THRESHOLD, freeGifts } from '@/lib/promotions'
import { formatPrice } from '@/lib/store-products'
import { useCart } from '@/components/storefront/cart-store'

export default function CartRewards({ compact = false }: { compact?: boolean }) {
  const { subtotal, selectedGift, selectGift } = useCart()
  const giftSlider = useRef<HTMLDivElement>(null)
  const shippingProgress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100)
  const shippingRemaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal)
  const giftRemaining = Math.max(0, FREE_GIFT_THRESHOLD - subtotal)
  const scrollGifts = (direction: number) => giftSlider.current?.scrollBy({ left: direction * 190, behavior: 'smooth' })

  return (
    <section className={'cart-rewards ' + (compact ? 'cart-rewards-compact' : '')} aria-label="Order offers">
      <div className="reward-progress-list">
        <div className="reward-progress-item">
          <div className="reward-progress-copy"><strong>Complimentary shipping</strong><span>{shippingRemaining ? 'Add ' + formatPrice(shippingRemaining) + ' more' : 'Unlocked'}</span></div>
          <div className="reward-progress-track" role="progressbar" aria-label="Free shipping progress" aria-valuemin={0} aria-valuemax={FREE_SHIPPING_THRESHOLD} aria-valuenow={Math.min(subtotal, FREE_SHIPPING_THRESHOLD)}><span style={{ width: shippingProgress + '%' }} /></div>
        </div>
      </div>

      <div className="gift-unlock-copy">
        {giftRemaining > 0
          ? <>Shop <strong>{formatPrice(giftRemaining)} more</strong> to unlock your free gift, then select one below.</>
          : <><strong>Your free gift is unlocked.</strong> Choose one complimentary extra below.</>}
      </div>

      <div className="gift-selector-heading">
        <div><span className="section-kicker">A little something extra</span><h3>Choose your free gift</h3></div>
        {selectedGift && <span className="gift-selected-label"><Check size={12} /> Selected</span>}
      </div>
      <div className="gift-slider-wrap">
        <button className="gift-slider-arrow" type="button" aria-label="Previous gifts" onClick={() => scrollGifts(-1)}><ChevronLeft size={16} /></button>
        <div className="gift-slider" ref={giftSlider}>
          {freeGifts.map((gift) => {
            const locked = subtotal < FREE_GIFT_THRESHOLD
            const selected = selectedGift?.id === gift.id
            return (
              <button
                className={'gift-choice ' + (selected ? 'is-selected ' : '') + (locked ? 'is-locked' : '')}
                key={gift.id}
                type="button"
                disabled={locked}
                aria-pressed={selected}
                onClick={() => selectGift(selected ? null : gift.id)}
              >
                <span className="gift-choice-image"><Image src={gift.image} alt={gift.alt} width={160} height={160} sizes="116px" />{locked ? <span className="gift-lock"><LockKeyhole size={12} /></span> : selected ? <span className="gift-check"><Check size={13} /></span> : null}</span>
                <span className="gift-choice-name">{gift.name}</span>
                <span className="gift-choice-price">COMPLIMENTARY</span>
              </button>
            )
          })}
        </div>
        <button className="gift-slider-arrow" type="button" aria-label="Next gifts" onClick={() => scrollGifts(1)}><ChevronRight size={16} /></button>
      </div>
      {selectedGift && <p className="gift-selection-note" role="status">{selectedGift.name} is selected as your complimentary gift.</p>}
      {compact && <p className="rewards-fine-print">Complimentary gifts unlock at {formatPrice(FREE_GIFT_THRESHOLD)} merchandise subtotal.</p>}
    </section>
  )
}

'use client'

import Image from 'next/image'
import { Check, LockKeyhole } from 'lucide-react'
import { FREE_GIFT_THRESHOLD, FREE_SHIPPING_THRESHOLD, freeGifts } from '@/lib/promotions'
import { formatPrice } from '@/lib/store-products'
import { useCart } from '@/components/storefront/cart-store'

export default function CartRewards({ compact = false }: { compact?: boolean }) {
  const { subtotal, selectedGift, selectGift } = useCart()
  const shippingProgress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100)
  const giftProgress = Math.min(100, (subtotal / FREE_GIFT_THRESHOLD) * 100)
  const shippingRemaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal)
  const giftRemaining = Math.max(0, FREE_GIFT_THRESHOLD - subtotal)

  return (
    <section className={`cart-rewards ${compact ? 'cart-rewards-compact' : ''}`} aria-label="Order offers">
      <div className="reward-progress-list">
        <div className="reward-progress-item">
          <div className="reward-progress-copy"><strong>Complimentary shipping</strong><span>{shippingRemaining ? `Add ${formatPrice(shippingRemaining)} more` : 'Unlocked'}</span></div>
          <div className="reward-progress-track" role="progressbar" aria-label="Free shipping progress" aria-valuemin={0} aria-valuemax={FREE_SHIPPING_THRESHOLD} aria-valuenow={Math.min(subtotal, FREE_SHIPPING_THRESHOLD)}><span style={{ width: `${shippingProgress}%` }} /></div>
        </div>
        <div className="reward-progress-item">
          <div className="reward-progress-copy"><strong>Choose a free gift</strong><span>{giftRemaining ? `At ${formatPrice(FREE_GIFT_THRESHOLD)} · ${formatPrice(giftRemaining)} to go` : 'Choose one gift'}</span></div>
          <div className="reward-progress-track" role="progressbar" aria-label="Free gift progress" aria-valuemin={0} aria-valuemax={FREE_GIFT_THRESHOLD} aria-valuenow={Math.min(subtotal, FREE_GIFT_THRESHOLD)}><span style={{ width: `${giftProgress}%` }} /></div>
        </div>
      </div>

      <div className="gift-selector-heading">
        <div><span className="section-kicker">A little something extra</span><h3>Your free gift</h3></div>
        {selectedGift && <span className="gift-selected-label"><Check size={12} /> Added</span>}
      </div>
      <div className="gift-choice-grid">
        {freeGifts.map((gift) => {
          const locked = subtotal < FREE_GIFT_THRESHOLD
          const selected = selectedGift?.id === gift.id
          return (
            <button
              className={`gift-choice ${selected ? 'is-selected' : ''} ${locked ? 'is-locked' : ''}`}
              key={gift.id}
              type="button"
              disabled={locked}
              aria-pressed={selected}
              onClick={() => selectGift(selected ? null : gift.id)}
            >
              <span className="gift-choice-image"><Image src={gift.image} alt={gift.alt} width={128} height={128} sizes="(max-width: 620px) 34vw, 104px" />{locked ? <span className="gift-lock"><LockKeyhole size={12} /></span> : selected ? <span className="gift-check"><Check size={13} /></span> : null}</span>
              <span className="gift-choice-name">{gift.name}</span>
              <span className="gift-choice-price">FREE</span>
            </button>
          )
        })}
      </div>
      {subtotal < FREE_GIFT_THRESHOLD && <p className="gift-threshold-note">Free gift choices unlock when your bag reaches {formatPrice(FREE_GIFT_THRESHOLD)}.</p>}
      {selectedGift && <p className="gift-selection-note" role="status">{selectedGift.name} is in your bag as a complimentary gift.</p>}
      {compact && <p className="rewards-fine-print">Offers are based on your merchandise subtotal.</p>}
    </section>
  )
}

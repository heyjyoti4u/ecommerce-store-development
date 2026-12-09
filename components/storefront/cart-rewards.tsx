'use client'

import Image from 'next/image'
import { Check, ChevronLeft, ChevronRight, Gift, LockKeyhole } from 'lucide-react'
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
  const giftUnlocked = giftRemaining === 0
  const scrollGifts = (direction: number) => giftSlider.current?.scrollBy({ left: direction * 210, behavior: 'smooth' })

  return (
    <section className={'cart-rewards ' + (compact ? 'cart-rewards-compact' : '')} aria-label="Order offers">
      <div className="reward-progress-list">
        <div className="reward-progress-item">
          <div className="reward-progress-copy"><strong>Complimentary shipping</strong><span>{shippingRemaining ? 'Add ' + formatPrice(shippingRemaining) + ' more' : 'Unlocked'}</span></div>
          <div className="reward-progress-track" role="progressbar" aria-label="Free shipping progress" aria-valuemin={0} aria-valuemax={FREE_SHIPPING_THRESHOLD} aria-valuenow={Math.min(subtotal, FREE_SHIPPING_THRESHOLD)}><span style={{ width: shippingProgress + '%' }} /></div>
        </div>
      </div>

      <div className={'gift-unlock-banner ' + (giftUnlocked ? 'is-unlocked' : '')}>
        <span className="gift-unlock-icon">{giftUnlocked ? <Check size={19} /> : <Gift size={19} />}</span>
        <div>
          <span className="gift-unlock-eyebrow">{giftUnlocked ? 'A LITTLE SOMETHING EXTRA' : 'YOUR COMPLIMENTARY GIFT'}</span>
          <p>{giftUnlocked
            ? <><strong>You’ve unlocked a little something extra.</strong> Claim your free gift — choose your favourite below.</>
            : <>Shop <strong>{formatPrice(giftRemaining)} more</strong> to unlock your free gift.</>}</p>
        </div>
      </div>

      <div className={'gift-content ' + (!giftUnlocked ? 'is-locked' : 'is-unlocked')}>
        <div className="gift-selector-heading">
          <div><span className="section-kicker">A little something extra</span><h3>{giftUnlocked ? 'Claim your free gift' : 'Choose your free gift'}</h3></div>
          {selectedGift && giftUnlocked && <span className="gift-selected-label"><Check size={12} /> Selected</span>}
        </div>
        <div className="gift-slider-wrap">
          <button className="gift-slider-arrow" type="button" aria-label="Previous gifts" onClick={() => scrollGifts(-1)} disabled={!giftUnlocked}><ChevronLeft size={16} /></button>
          <div className="gift-slider" ref={giftSlider}>
            {freeGifts.map((gift) => {
              const selected = selectedGift?.id === gift.id
              return (
                <button
                  className={'gift-choice ' + (selected ? 'is-selected' : '')}
                  key={gift.id}
                  type="button"
                  disabled={!giftUnlocked}
                  aria-pressed={selected}
                  onClick={() => selectGift(selected ? null : gift.id)}
                >
                  <span className="gift-choice-image"><Image src={gift.image} alt={gift.alt} width={180} height={180} sizes="(max-width: 620px) 42vw, (max-width: 900px) 28vw, 160px" />{!giftUnlocked ? <span className="gift-lock"><LockKeyhole size={13} /></span> : selected ? <span className="gift-check"><Check size={14} /></span> : null}</span>
                  <span className="gift-choice-name">{gift.name}</span>
                  <span className="gift-choice-price">COMPLIMENTARY</span>
                </button>
              )
            })}
          </div>
          <button className="gift-slider-arrow" type="button" aria-label="Next gifts" onClick={() => scrollGifts(1)} disabled={!giftUnlocked}><ChevronRight size={16} /></button>
        </div>
        {selectedGift && giftUnlocked && <p className="gift-selection-note" role="status">{selectedGift.name} is yours — added as your complimentary gift.</p>}
      </div>
    </section>
  )
}

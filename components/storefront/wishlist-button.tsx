'use client'

import { useState } from 'react'
import { Heart } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useWishlist } from '@/components/storefront/wishlist-store'

export default function WishlistButton({ productId, className = '', showLabel = false }: { productId: string; className?: string; showLabel?: boolean }) {
  const router = useRouter()
  const { ids, ready, signedIn, setSaved } = useWishlist()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const saved = ids.includes(productId)

  async function toggle() {
    if (busy) return
    if (!signedIn) { router.push(`/account/signin?next=${encodeURIComponent(window.location.pathname)}`); return }
    setBusy(true)
    setMessage('')
    try {
      await setSaved(productId, !saved)
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not update your wishlist.')
    } finally { setBusy(false) }
  }

  return <span className="wishlist-control">
    <button className={`oro-wishlist-button ${saved ? 'is-saved' : ''} ${className}`} type="button" onClick={() => void toggle()} disabled={busy || !ready} aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={saved} title={saved ? 'Remove from wishlist' : 'Add to wishlist'}>
      <Heart size={17} fill={saved ? 'currentColor' : 'none'} />{showLabel && <span>Wishlist</span>}
    </button>
    {message && <span className="wishlist-inline-message" role="status">{message}</span>}
  </span>
}

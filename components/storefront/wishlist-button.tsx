'use client'

import { useEffect, useState } from 'react'
import { Heart } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { confirmAction } from '@/lib/confirm'
import { useWishlist } from '@/components/storefront/wishlist-store'

export default function WishlistButton({ productId, className = '', showLabel = false }: { productId: string; className?: string; showLabel?: boolean }) {
  const router = useRouter()
  const { ids, ready, signedIn, setSaved } = useWishlist()
  const [message, setMessage] = useState('')
  const saved = ids.includes(productId)

  // The error note sits over the product name, so it does not stay there.
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 4000)
    return () => window.clearTimeout(timer)
  }, [message])

  async function toggle() {
    if (!signedIn) { router.push(`/account/signin?next=${encodeURIComponent(window.location.pathname)}`); return }
    if (saved && !await confirmAction({ title: 'Remove from wishlist?', confirmLabel: 'Remove', cancelLabel: 'Keep it' })) return
    setMessage('')
    try {
      await setSaved(productId, !saved)
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not update your wishlist.')
    }
  }

  return <span className="wishlist-control">
    <button className={`oro-wishlist-button ${saved ? 'is-saved' : ''} ${className}`} type="button" onClick={() => void toggle()} disabled={!ready} aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={saved} title={saved ? 'Remove from wishlist' : 'Add to wishlist'}>
      <Heart size={17} fill={saved ? 'currentColor' : 'none'} />{showLabel && <span>Wishlist</span>}
    </button>
    {message && <span className="wishlist-inline-message" role="status">{message}</span>}
  </span>
}

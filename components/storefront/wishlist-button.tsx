'use client'

import { useEffect, useState } from 'react'
import { Heart } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { getFirebaseAuth } from '@/lib/firebase/client'

export default function WishlistButton({ productId, className = '', onRemoved, showLabel = false }: { productId: string; className?: string; onRemoved?: () => void; showLabel?: boolean }) {
  const router = useRouter()
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    void (async () => {
      try {
        const auth = await getFirebaseAuth()
        unsubscribe = auth.onAuthStateChanged(async (user: any) => {
          if (!active) return
          if (!user) { setSaved(false); setReady(true); return }
          try {
            const token = await user.getIdToken()
            const accountResponse = await fetch('/api/account/data', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
            const account = await accountResponse.json()
            if (!accountResponse.ok) throw new Error(account.error || 'Could not load your account.')
            const response = await fetch('/api/wishlist', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
            const result = await response.json()
            if (!response.ok) throw new Error(result.error || 'Wishlist unavailable.')
            if (active) setSaved((result.productIds as string[]).includes(productId))
          } catch (cause) {
            if (active) setMessage(cause instanceof Error ? cause.message : 'Wishlist unavailable.')
          } finally { if (active) setReady(true) }
        })
      } catch {
        if (active) { setMessage('Wishlist is temporarily unavailable.'); setReady(true) }
      }
    })()
    return () => { active = false; unsubscribe?.() }
  }, [productId])

  async function toggleWishlist() {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const auth = await getFirebaseAuth()
      const user = auth.currentUser
      if (!user) { router.push(`/account?next=${encodeURIComponent('/wishlist')}`); return }
      const token = await user.getIdToken()
      const accountResponse = await fetch('/api/account/data', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      const account = await accountResponse.json()
      if (!accountResponse.ok) throw new Error(account.error || 'Could not load your account.')
      const response = await fetch('/api/wishlist', {
        method: saved ? 'DELETE' : 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not update your wishlist.')
      setSaved(Boolean(result.saved))
      if (saved) onRemoved?.()
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not update your wishlist.')
    } finally { setBusy(false) }
  }

  return <span className="wishlist-control">
    <button className={`oro-wishlist-button ${saved ? 'is-saved' : ''} ${className}`} type="button" onClick={() => void toggleWishlist()} disabled={busy || !ready} aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={saved} title={saved ? 'Remove from wishlist' : 'Add to wishlist'}>
      <Heart size={17} fill={saved ? 'currentColor' : 'none'} />{showLabel && <span>Wishlist</span>}
    </button>
    {message && <span className="wishlist-inline-message" role="status">{message}</span>}
  </span>
}

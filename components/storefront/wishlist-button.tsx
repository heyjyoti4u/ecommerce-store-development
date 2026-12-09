'use client'

import { useEffect, useState } from 'react'
import { Heart } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'
import { getFirebaseAuth } from '@/lib/firebase/client'

export default function WishlistButton({ productId, className = '', onRemoved, showLabel = false }: { productId: string; className?: string; onRemoved?: () => void; showLabel?: boolean }) {
  const router = useRouter()
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    void (async () => {
      try {
        const auth = await getFirebaseAuth()
        unsubscribe = auth.onAuthStateChanged(async (firebaseUser: any) => {
          if (!active) return
          if (!firebaseUser) { setSaved(false); setReady(true); return }
          try {
            const token = await firebaseUser.getIdToken()
            const response = await fetch('/api/account/data', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
            const result = await response.json()
            if (!response.ok) throw new Error(result.error ?? 'Could not load your account.')
            const userId = result.profile?.user_id
            if (!userId) throw new Error('Customer profile is not available.')
            const { data: row, error } = await getSupabaseBrowserClient().from('wishlist_items')
              .select('product_id').eq('user_id', userId).eq('product_id', productId).maybeSingle()
            if (error) throw error
            if (active) setSaved(Boolean(row))
          } catch {
            if (active) setSaved(false)
          } finally { if (active) setReady(true) }
        })
      } catch { if (active) setReady(true) }
    })()
    return () => { active = false; unsubscribe?.() }
  }, [productId])

  async function toggleWishlist() {
    if (busy) return
    setBusy(true)
    try {
      const auth = await getFirebaseAuth()
      const firebaseUser = auth.currentUser
      if (!firebaseUser) { router.push(`/account?next=${encodeURIComponent('/wishlist')}`); return }
      const token = await firebaseUser.getIdToken()
      const accountResponse = await fetch('/api/account/data', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      const account = await accountResponse.json()
      if (!accountResponse.ok) throw new Error(account.error ?? 'Could not load your account.')
      const userId = account.profile?.user_id
      if (!userId) throw new Error('Customer profile is not available.')
      const supabase = getSupabaseBrowserClient()
      if (saved) {
        const { error } = await supabase.from('wishlist_items').delete().eq('user_id', userId).eq('product_id', productId)
        if (error) throw error
        setSaved(false)
        onRemoved?.()
      } else {
        const { error } = await supabase.from('wishlist_items').insert({ user_id: userId, product_id: productId })
        if (error) throw error
        setSaved(true)
      }
    } catch (cause) {
      window.alert(cause instanceof Error ? cause.message : 'Could not update your wishlist.')
    } finally { setBusy(false) }
  }

  return <button className={`oro-wishlist-button ${saved ? 'is-saved' : ''} ${className}`} type="button" onClick={() => void toggleWishlist()} disabled={busy || !ready} aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={saved} title={saved ? 'Remove from wishlist' : 'Add to wishlist'}>
    <Heart size={17} fill={saved ? 'currentColor' : 'none'} />{showLabel && <span>Wishlist</span>}
  </button>
}

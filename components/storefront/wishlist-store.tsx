'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { getFirebaseAuth } from '@/lib/firebase/client'

type WishlistValue = {
  ids: string[]
  ready: boolean
  signedIn: boolean
  error: string
  start: () => void
  setSaved: (productId: string, saved: boolean) => Promise<void>
}

const WishlistContext = createContext<WishlistValue | null>(null)

async function api(user: any, path: string, init: RequestInit = {}) {
  const token = await user.getIdToken()
  const response = await fetch(path, { ...init, cache: 'no-store', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } })
  const result = await response.json().catch(() => ({}))
  return { response, result }
}

/** Calls the wishlist API, preparing a brand-new customer profile first if needed. */
async function wishlistRequest(user: any, init?: RequestInit) {
  let { response, result } = await api(user, '/api/wishlist', init)
  if (response.status === 409) {
    const account = await api(user, '/api/account/data')
    if (!account.response.ok) throw new Error(account.result.error || 'Could not load your account.')
    ;({ response, result } = await api(user, '/api/wishlist', init))
  }
  if (!response.ok) throw new Error(result.error || 'Wishlist unavailable.')
  return result
}

/** One wishlist load for the whole page, however many hearts are on it. */
export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const [wanted, setWanted] = useState(false)
  const [ids, setIds] = useState<string[]>([])
  const [ready, setReady] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [error, setError] = useState('')
  const userRef = useRef<any>(null)

  // Nothing loads until a component on the page actually needs the wishlist.
  const start = useCallback(() => setWanted(true), [])

  useEffect(() => {
    if (!wanted) return
    let active = true
    let request = 0
    let unsubscribe: (() => void) | undefined
    void (async () => {
      try {
        const auth = await getFirebaseAuth()
        if (!active) return
        unsubscribe = auth.onAuthStateChanged(async (user: any) => {
          const current = ++request
          const verified = user?.emailVerified ? user : null
          userRef.current = verified
          setIds([])
          setError('')
          setSignedIn(Boolean(verified))
          if (!verified) { setReady(true); return }
          setReady(false)
          try {
            const result = await wishlistRequest(verified)
            if (active && current === request) setIds(result.productIds ?? [])
          } catch (cause) {
            if (active && current === request) setError(cause instanceof Error ? cause.message : 'Wishlist unavailable.')
          } finally {
            if (active && current === request) setReady(true)
          }
        })
      } catch {
        if (active) { setError('Wishlist is temporarily unavailable.'); setReady(true) }
      }
    })()
    return () => { active = false; unsubscribe?.() }
  }, [wanted])

  const setSaved = useCallback(async (productId: string, saved: boolean) => {
    const user = userRef.current
    if (!user) throw new Error('Sign in to use your wishlist.')
    await wishlistRequest(user, { method: saved ? 'POST' : 'DELETE', body: JSON.stringify({ productId }) })
    setIds((current) => saved ? [productId, ...current.filter((id) => id !== productId)] : current.filter((id) => id !== productId))
  }, [])

  return <WishlistContext.Provider value={{ ids, ready, signedIn, error, start, setSaved }}>{children}</WishlistContext.Provider>
}

export function useWishlist() {
  const value = useContext(WishlistContext)
  if (!value) throw new Error('useWishlist must be used inside WishlistProvider')
  const { start } = value
  useEffect(() => { start() }, [start])
  return value
}

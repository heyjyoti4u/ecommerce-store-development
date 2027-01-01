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
const GUEST_KEY = 'oro-wishlist-guest-v1'

function readGuestIds(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch { return [] }
}

function writeGuestIds(ids: string[]) {
  try { localStorage.setItem(GUEST_KEY, JSON.stringify(ids)) } catch { /* storage may be disabled */ }
}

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

/** One wishlist load for the whole page, however many hearts are on it.
 *  Guests keep their hearts on this device; signing in merges them into the account wishlist. */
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
          setError('')
          setSignedIn(Boolean(verified))
          if (!verified) {
            setIds(readGuestIds())
            setReady(true)
            return
          }
          setReady(false)
          try {
            const result = await wishlistRequest(verified)
            if (!active || current !== request) return
            const serverIds: string[] = result.productIds ?? []
            // Merge anything saved as a guest into the account, then clear the guest copy.
            const guestOnly = readGuestIds().filter((id) => !serverIds.includes(id))
            let merged = serverIds
            if (guestOnly.length) {
              for (const productId of guestOnly) {
                try { await wishlistRequest(verified, { method: 'POST', body: JSON.stringify({ productId }) }) } catch { /* keep merging the rest */ }
              }
              const refreshed = await wishlistRequest(verified)
              merged = refreshed.productIds ?? serverIds
              writeGuestIds([])
            }
            if (active && current === request) setIds(merged)
          } catch (cause) {
            if (active && current === request) setError(cause instanceof Error ? cause.message : 'Wishlist unavailable.')
          } finally {
            if (active && current === request) setReady(true)
          }
        })
      } catch {
        if (active) { setIds(readGuestIds()); setReady(true) }
      }
    })()
    return () => { active = false; unsubscribe?.() }
  }, [wanted])

  // Optimistic: the heart changes at once and is put back only if saving fails.
  // Guests save on this device only; signed-in customers save to their account.
  // Changes to one product are sent in the order they were made.
  const queue = useRef(new Map<string, Promise<unknown>>())
  const confirmed = useRef(new Map<string, boolean>())
  const setSaved = useCallback(async (productId: string, saved: boolean) => {
    const apply = (value: boolean) => setIds((current) => {
      const others = current.filter((id) => id !== productId)
      return value ? [productId, ...others] : others
    })
    apply(saved)
    const user = userRef.current
    if (!user) {
      const guest = readGuestIds().filter((id) => id !== productId)
      writeGuestIds(saved ? [productId, ...guest] : guest)
      confirmed.current.set(productId, saved)
      return
    }
    // With nothing in flight, the server holds the opposite of what was just asked for.
    if (!queue.current.has(productId)) confirmed.current.set(productId, !saved)
    const request = (queue.current.get(productId) ?? Promise.resolve()).catch(() => {})
      .then(() => wishlistRequest(user, { method: saved ? 'POST' : 'DELETE', body: JSON.stringify({ productId }) }))
      .then(() => { confirmed.current.set(productId, saved) })
    queue.current.set(productId, request)
    try { await request }
    catch (cause) {
      // A newer click replaces this one, so only the latest may roll the heart back.
      if (queue.current.get(productId) === request && userRef.current === user) apply(confirmed.current.get(productId) ?? !saved)
      throw cause
    } finally {
      if (queue.current.get(productId) === request) queue.current.delete(productId)
    }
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

'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Product } from '@/lib/store-products'
import { cartKey, maxAllowed, mergeCartLine, reconcileCart, type CartLine } from '@/lib/cart'
import { FREE_GIFT_THRESHOLD, freeGifts } from '@/lib/promotions'

export type { CartLine }
export { cartKey }

type CartContextValue = {
  /** False until the saved bag has been read, so pages do not flash "empty". */
  hydrated: boolean
  items: CartLine[]
  count: number
  subtotal: number
  drawerOpen: boolean
  selectedGift: Product | null
  selectGift: (giftId: string | null) => void
  add: (product: Product, size: string, color: string, quantity?: number) => void
  setQuantity: (key: string, quantity: number) => void
  remove: (key: string) => void
  clear: () => void
  /** Re-reads current prices and stock for what is in the bag. */
  refresh: () => void
  openDrawer: () => void
  closeDrawer: () => void
}

const CartContext = createContext<CartContextValue | null>(null)
const CART_STORAGE_KEY = 'oro-cart-v1'
const GIFT_STORAGE_KEY = 'oro-cart-gift-v1'

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartLine[]>([])
  const [hydrated, setHydrated] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedGiftId, setSelectedGiftId] = useState<string | null>(null)
  const pendingAdds = useRef<CartLine[]>([])

  const refreshProducts = useCallback((lines: CartLine[]) => {
    const requested = new Set(lines.map((line) => line.product.id))
    if (!requested.size) return
    fetch(`/api/products?ids=${encodeURIComponent([...requested].join(','))}`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((data: { products?: Product[] } | null) => {
        if (data?.products) setItems((current) => reconcileCart(current, data.products!, requested))
      })
      .catch(() => { /* keep the saved bag; checkout re-checks everything on the server */ })
  }, [])

  useEffect(() => {
    let savedItems: CartLine[] = []
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY)
      if (saved) {
        const parsed: unknown = JSON.parse(saved)
        if (Array.isArray(parsed)) {
          savedItems = parsed.filter((line): line is CartLine => {
            if (!line || typeof line !== 'object') return false
            const candidate = line as Partial<CartLine>
            return Boolean(
              candidate.product && typeof candidate.product.id === 'string' &&
              typeof candidate.product.name === 'string' &&
              Number.isFinite(candidate.product.price) &&
              typeof candidate.size === 'string' &&
              typeof candidate.color === 'string' &&
              Number.isInteger(candidate.quantity) && Number(candidate.quantity) > 0 &&
              Number(candidate.quantity) <= 10
            )
          })
        }
      }
    } catch {
      try { window.localStorage.removeItem(CART_STORAGE_KEY) } catch { /* storage may be disabled */ }
    }
    const restoredItems = pendingAdds.current.reduce(mergeCartLine, savedItems)
    setItems(restoredItems)
    try {
      const savedGiftId = window.localStorage.getItem(GIFT_STORAGE_KEY)
      const restoredSubtotal = restoredItems.reduce((sum, line) => sum + line.product.price * line.quantity, 0)
      if (savedGiftId && restoredSubtotal >= FREE_GIFT_THRESHOLD && freeGifts.some((gift) => gift.id === savedGiftId)) setSelectedGiftId(savedGiftId)
    } catch { /* gift selection remains optional when browser storage is unavailable */ }
    pendingAdds.current = []
    setHydrated(true)

    // The saved copy of each product may be days old; refresh price and stock.
    refreshProducts(restoredItems)
  }, [refreshProducts])

  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items))
    } catch {
      // Checkout remains usable when browser storage is unavailable or full.
    }
  }, [items, hydrated])

  const subtotal = items.reduce((sum, line) => sum + line.product.price * line.quantity, 0)
  const selectedGift = freeGifts.find((gift) => gift.id === selectedGiftId) ?? null

  useEffect(() => {
    if (!hydrated || subtotal >= FREE_GIFT_THRESHOLD) return
    setSelectedGiftId(null)
  }, [hydrated, subtotal])

  useEffect(() => {
    if (!hydrated) return
    try {
      if (selectedGiftId) window.localStorage.setItem(GIFT_STORAGE_KEY, selectedGiftId)
      else window.localStorage.removeItem(GIFT_STORAGE_KEY)
    } catch { /* gift selection remains optional when browser storage is unavailable */ }
  }, [selectedGiftId, hydrated])

  const openDrawer = useCallback(() => setDrawerOpen(true), [])
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  const value = useMemo<CartContextValue>(() => ({
    hydrated,
    items,
    count: items.reduce((sum, line) => sum + line.quantity, 0),
    subtotal,
    drawerOpen,
    selectedGift,
    selectGift(giftId) {
      if (!giftId) { setSelectedGiftId(null); return }
      if (subtotal < FREE_GIFT_THRESHOLD || !freeGifts.some((gift) => gift.id === giftId)) return
      setSelectedGiftId(giftId)
    },
    add(product, size, color, quantity = 1) {
      const addition = { product, size, color, quantity }
      if (maxAllowed(product, size, color) === 0) { if (typeof window !== 'undefined') window.alert('This variant is currently out of stock.'); return }
      if (!hydrated) {
        pendingAdds.current.push(addition)
        return
      }
      setItems((current) => mergeCartLine(current, addition))
    },
    setQuantity(key, quantity) {
      setItems((current) => current.flatMap((line) => {
        if (cartKey(line) !== key) return [line]
        if (quantity <= 0) return []
        const max = maxAllowed(line.product, line.size, line.color)
        return max > 0 ? [{ ...line, quantity: Math.min(max, quantity) }] : []
      }))
    },
    remove(key) { setItems((current) => current.filter((line) => cartKey(line) !== key)) },
    clear() {
      setItems([])
      setSelectedGiftId(null)
      try { window.localStorage.removeItem(CART_STORAGE_KEY); window.localStorage.removeItem(GIFT_STORAGE_KEY) } catch { /* storage may be disabled */ }
    },
    refresh() { refreshProducts(items) },
    openDrawer,
    closeDrawer,
  }), [refreshProducts, items, subtotal, selectedGift, drawerOpen, hydrated, openDrawer, closeDrawer])
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const value = useContext(CartContext)
  if (!value) throw new Error('useCart must be used inside CartProvider')
  return value
}

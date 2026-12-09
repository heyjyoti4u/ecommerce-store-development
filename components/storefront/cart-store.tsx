'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Product } from '@/lib/store-products'
import { getVariantStock } from '@/components/storefront/stock'
import { FREE_GIFT_THRESHOLD, freeGifts } from '@/lib/promotions'

export type CartLine = { product: Product; size: string; color: string; quantity: number }
type CartContextValue = {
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
  openDrawer: () => void
  closeDrawer: () => void
}

const CartContext = createContext<CartContextValue | null>(null)
const CART_STORAGE_KEY = 'oro-cart-v1'
const GIFT_STORAGE_KEY = 'oro-cart-gift-v1'
export const cartKey = (line: CartLine) => `${line.product.id}:${line.size}:${line.color}`

function maxAllowed(product: Product, size: string, color: string) {
  const stock = getVariantStock(product, size, color)
  return stock === null ? 10 : Math.max(0, Math.min(10, stock))
}

function mergeCartLine(items: CartLine[], addition: CartLine) {
  const existing = items.find((line) => cartKey(line) === cartKey(addition))
  const max = maxAllowed(addition.product, addition.size, addition.color)
  if (max === 0) return items
  if (!existing) return [...items, { ...addition, quantity: Math.min(max, addition.quantity) }]
  return items.map((line) => line === existing ? { ...line, quantity: Math.min(max, line.quantity + addition.quantity) } : line)
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartLine[]>([])
  const [hydrated, setHydrated] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedGiftId, setSelectedGiftId] = useState<string | null>(null)
  const pendingAdds = useRef<CartLine[]>([])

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
  }, [])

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
    openDrawer,
    closeDrawer,
  }), [items, subtotal, selectedGift, drawerOpen, hydrated, openDrawer, closeDrawer])
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const value = useContext(CartContext)
  if (!value) throw new Error('useCart must be used inside CartProvider')
  return value
}

import type { Product } from './store-products'

export const FREE_SHIPPING_THRESHOLD = 699
export const FREE_SHIPPING_FEE = 150
export const FREE_GIFT_THRESHOLD = 999

export const freeGifts: Product[] = [
  {
    id: 'gift-embroidered-tote',
    name: 'Embroidered Mini Tote',
    category: 'Accessories',
    price: 0,
    image: '/product-gifts/embroidered-tote.webp',
    alt: 'Natural canvas mini tote with a small embroidered ORO mark',
    description: 'A little everyday tote in natural cotton canvas.',
    sizes: ['One size'],
    colors: ['Natural'],
  },
  {
    id: 'gift-travel-pouch',
    name: 'Oat Travel Pouch',
    category: 'Accessories',
    price: 0,
    image: '/product-gifts/travel-pouch.webp',
    alt: 'Oat-colored canvas travel pouch with a cognac zipper pull',
    description: 'A soft, handy pouch for the small things you carry.',
    sizes: ['One size'],
    colors: ['Oat'],
  },
  {
    id: 'gift-cotton-scarf',
    name: 'Printed Cotton Scarf',
    category: 'Accessories',
    price: 0,
    image: '/product-gifts/cotton-scarf.webp',
    alt: 'Folded ivory cotton scarf with a muted sage and cognac border',
    description: 'A light cotton square with a quiet, considered border.',
    sizes: ['One size'],
    colors: ['Ivory'],
  },
  {
    id: 'gift-hair-clips',
    name: 'Cognac Hair Clip Pair',
    category: 'Accessories',
    price: 0,
    image: '/product-gifts/hair-clips.webp',
    alt: 'Pair of matte cognac acetate hair clips with gold details',
    description: 'Two polished clips for an easy everyday finish.',
    sizes: ['One size'],
    colors: ['Cognac'],
  },
]

export const freeGiftIds = new Set(freeGifts.map((gift) => gift.id))

export function shippingFor(subtotal: number) {
  return subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FREE_SHIPPING_FEE
}

export function discountPercent(price: number, oldPrice?: number) {
  if (!oldPrice || oldPrice <= price) return 0
  return Math.round(((oldPrice - price) / oldPrice) * 100)
}

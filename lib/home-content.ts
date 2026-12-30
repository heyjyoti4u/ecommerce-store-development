// Every photo and headline on the home page lives here, so real product shoots can
// replace these placeholders without touching the layout.
import { unsplash } from '@/lib/images'

const street = unsplash('photo-1529139574466-a303027c1d8b', 2000)
const friends = unsplash('photo-1483985988355-763728e1935b', 1600)
const outfit = unsplash('photo-1539109136881-3be0616acf4b', 1200)
const handbag = unsplash('photo-1584917865442-de89df76afd3', 1200)

export const slides = [
  { image: street, title: 'The new season', line: 'Pieces for the in-between. Made to wear on repeat.', cta: 'Shop now', href: '/products' },
  { image: friends, title: 'Out all day', line: 'Easy layers that keep up from first coffee to last call.', cta: 'Shop clothing', href: '/products?category=Clothing' },
  { image: handbag, title: 'Carry more', line: 'Roomy, structured bags for the things you actually need.', cta: 'Shop bags', href: '/products?category=Bags' },
]

export const duo = [
  { image: outfit, title: 'Clothing', href: '/products?category=Clothing' },
  { image: handbag, title: 'Bags', href: '/products?category=Bags' },
]

export const tiles = [
  { image: '/product-linen-dress.webp', title: 'Dresses & layers', href: '/products?category=Clothing' },
  { image: '/product-carryall.webp', title: 'Everyday carry', href: '/products?category=Bags' },
  { image: '/product-gold-hoops.webp', title: 'Little extras', href: '/products?category=Accessories' },
  { image: '/product-linen-dress-alt.webp', title: 'On sale', href: '/sale' },
]

export const lookbook = [
  '/atelier-hero.webp', '/product-linen-dress-alt.webp', '/product-carryall-alt.webp',
  '/product-gold-hoops-alt.webp', '/product-linen-dress.webp', '/product-carryall.webp',
]

export const banner = friends

export const gifts = [
  { image: '/product-gifts/embroidered-tote.webp', name: 'Mini tote' },
  { image: '/product-gifts/travel-pouch.webp', name: 'Travel pouch' },
  { image: '/product-gifts/cotton-scarf.webp', name: 'Cotton scarf' },
  { image: '/product-gifts/hair-clips.webp', name: 'Hair clips' },
]

export const faqs = [
  ['How much is delivery?', 'Orders of ₹699 or more ship free. Below that, delivery is ₹150.'],
  ['How can I pay?', 'Cash on delivery, or UPI and cards online through Razorpay.'],
  ['Why do I need to confirm on WhatsApp?', 'After ordering, send us one WhatsApp message so we know you want it delivered. Then we process it.'],
  ['Can I return something?', 'Yes. Contact us within seven days of delivery for eligible, unworn items in original condition.'],
  ['Can I cancel an order?', 'You can cancel from your account before the order ships. Online payments go back to the original method.'],
]

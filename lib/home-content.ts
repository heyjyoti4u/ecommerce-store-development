// Every photo and headline on the home page lives here, so real product shoots can
// replace these placeholders without touching the layout.
import { unsplash } from '@/lib/images'

// Real photography under the free Unsplash License.
const photo = (id: string, width = 900) => unsplash(`photo-${id}`, width)

export const slides = [
  { image: photo('1662532577856-e8ee8b138a8b', 2200), title: 'The new season', line: 'Pieces for the in-between. Made to wear on repeat.', cta: 'Shop now', href: '/products' },
  { image: photo('1612731486606-2614b4d74921', 2200), title: 'Out all day', line: 'Easy layers that keep up from first coffee to last call.', cta: 'Shop clothing', href: '/products?category=Clothing' },
  { image: photo('1577909698488-3c3705c9c265', 2200), title: 'Carry more', line: 'Bags for the things you actually need.', cta: 'Shop bags', href: '/products?category=Bags' },
]

export const duo = [
  { image: photo('1589351189946-b8eb5e170ba6', 1200), title: 'Clothing', href: '/products?category=Clothing' },
  { image: photo('1560891958-68bb1fe7fb78', 1200), title: 'Bags', href: '/products?category=Bags' },
]

export const tiles = [
  { image: photo('1575633596232-b768665ea397'), title: 'Dresses & layers', href: '/products?category=Clothing' },
  { image: photo('1559563458-527698bf5295'), title: 'Everyday carry', href: '/products?category=Bags' },
  { image: photo('1610214354095-684029c14300'), title: 'Little extras', href: '/products?category=Accessories' },
  { image: photo('1556630184-066f7ac4e15f'), title: 'On sale', href: '/sale' },
]

export const lookbook = [
  '1561579837-703b7e147e34', '1725526750253-0abf4c3f4665', '1671644730555-916aa8d8157f',
  '1561579575-5913b3fdbfde', '1676716107070-1f9ef2a1ac3e', '1561579700-35cab6f3e945',
].map((id) => photo(id))

export const banner = photo('1524275406383-49f669cf763a', 2200)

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

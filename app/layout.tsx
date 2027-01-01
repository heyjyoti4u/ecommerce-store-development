import type { Metadata, Viewport } from 'next'
import './globals.css'
import { CartProvider } from '@/components/storefront/cart-store'
import { WishlistProvider } from '@/components/storefront/wishlist-store'
import { siteUrl } from '@/lib/site'
import Magnetic from '@/components/motion/magnetic'
import SiteFooter from '@/components/site-footer'
import MobileBar from '@/components/mobile-bar'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } },
  title: 'ORO — Everyday clothes & considered accessories',
  description: 'Shop thoughtfully made clothes, bags and accessories from ORO. Enjoy free shipping on orders of ₹699+ and choose a complimentary gift at ₹999+.',
  applicationName: 'ORO',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'ORO',
  },
  icons: {
    icon: [
      { url: '/oro-app-icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/oro-app-icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/oro-apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#f6f6f6',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className="bg-background">
      <body className="antialiased">
        <CartProvider><WishlistProvider>{children}<SiteFooter /><MobileBar /><Magnetic /></WishlistProvider></CartProvider>
      </body>
    </html>
  )
}

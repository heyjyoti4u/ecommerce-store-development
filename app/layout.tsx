import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import { CartProvider } from '@/components/storefront/cart-store'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://oro.store'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: '/',
    siteName: 'ORO',
    title: 'ORO — Everyday clothes & considered accessories',
    description: 'Thoughtfully chosen clothes, bags and accessories for everyday.',
    images: [{ url: '/oro-app-icon-512.png', width: 512, height: 512, alt: 'ORO' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ORO — Everyday clothes & considered accessories',
    description: 'Thoughtfully chosen clothes, bags and accessories for everyday.',
    images: ['/oro-app-icon-512.png'],
  },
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
  themeColor: '#f8f7f3',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className="bg-background">
      <body className="antialiased">
        <CartProvider>{children}</CartProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}

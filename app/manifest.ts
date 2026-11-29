import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'ORO — Everyday clothes & considered accessories',
    short_name: 'ORO',
    description: 'Thoughtful clothes, bags and accessories for everyday.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#f8f7f3',
    theme_color: '#29382f',
    categories: ['shopping', 'lifestyle'],
    icons: [
      { src: '/oro-app-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/oro-app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/oro-app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}

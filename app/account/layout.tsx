import { preconnect } from 'react-dom'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Your account — ORO',
  robots: { index: false, follow: false, noarchive: true },
}

export default function PrivateLayout({ children }: { children: React.ReactNode }) {
  preconnect('https://www.gstatic.com') // the sign-in library loads from here
  return children
}

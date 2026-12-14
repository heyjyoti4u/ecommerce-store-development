import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Private order confirmation page — ORO',
  robots: { index: false, follow: false, noarchive: true },
}

export default function PrivateLayout({ children }: { children: React.ReactNode }) {
  return children
}

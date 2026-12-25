'use client'

import Link from 'next/link'
import StoreHeader from '@/components/store-header'

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <><StoreHeader /><main className="store-page confirmation-page">
    <span className="section-kicker">Something went wrong</span>
    <h1>We couldn&apos;t load this page.</h1>
    <p>Your bag is saved. Please try again in a moment.</p>
    <button className="button-dark" type="button" onClick={reset}>Try again</button>
    <p><Link className="text-link" href="/">Back to home</Link></p>
  </main></>
}

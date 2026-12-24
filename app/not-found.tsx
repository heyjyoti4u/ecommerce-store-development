import Link from 'next/link'
import StoreHeader from '@/components/store-header'

export default function NotFound() {
  return <><StoreHeader /><main className="store-page confirmation-page">
    <span className="section-kicker">404</span>
    <h1>This piece has moved on.</h1>
    <p>The page you were looking for is no longer here.</p>
    <Link className="button-dark" href="/products">Explore the collection</Link>
  </main></>
}

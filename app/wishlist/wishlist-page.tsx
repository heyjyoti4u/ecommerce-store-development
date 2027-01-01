'use client'

import Link from 'next/link'
import { Heart } from 'lucide-react'
import StoreHeader from '@/components/store-header'
import ProductCard from '@/components/storefront/product-card'
import { useWishlist } from '@/components/storefront/wishlist-store'
import type { Product } from '@/lib/store-products'
import EmptyState from '@/components/empty-state'
import { ProductGridSkeleton } from '@/components/skeleton'

export default function WishlistPage({ products }: { products: Product[] }) {
  const { ids, ready, signedIn, error } = useWishlist()
  const savedProducts = ids.map((id) => products.find((product) => product.id === id)).filter((product): product is Product => Boolean(product))

  return <><StoreHeader /><main className="store-page wishlist-page">
    <div className="store-breadcrumb"><Link href="/">Home</Link><span>/</span> Wishlist</div>
    <div className="store-page-heading"><span className="section-kicker">Your saved pieces</span><h1 className="section-title">The ones you love.</h1><p className="section-intro">Keep your favourites close and come back whenever you&apos;re ready.</p></div>
    {!ready ? <ProductGridSkeleton count={4} label="Loading your wishlist" /> : error ? <p className="account-alert account-error" role="alert">{error}</p> : savedProducts.length ? <>{!signedIn && <p className="wishlist-guest-note">Saved on this device. <Link href="/account/signin?next=%2Fwishlist">Sign in</Link> to keep them in sync across your phone and computer.</p>}<p className="catalog-result-count">{savedProducts.length} saved {savedProducts.length === 1 ? 'piece' : 'pieces'}</p><div className="product-grid">{savedProducts.map((product) => <ProductCard key={product.id} product={product} />)}</div></> : <EmptyState icon={<Heart size={22} />} title="No favourites yet" text="Tap the heart on any piece and it will wait for you here." action={{ label: 'Explore the collection', href: '/products' }} />}
  </main></>
}

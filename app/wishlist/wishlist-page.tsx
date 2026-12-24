'use client'

import Link from 'next/link'
import { Heart, ShoppingBag } from 'lucide-react'
import StoreHeader from '@/components/store-header'
import ProductCard from '@/components/storefront/product-card'
import { useWishlist } from '@/components/storefront/wishlist-store'
import type { Product } from '@/lib/store-products'

export default function WishlistPage({ products }: { products: Product[] }) {
  const { ids, ready, signedIn, error } = useWishlist()
  const savedProducts = ids.map((id) => products.find((product) => product.id === id)).filter((product): product is Product => Boolean(product))

  return <><StoreHeader /><main className="store-page wishlist-page">
    <div className="store-breadcrumb"><Link href="/">Home</Link><span>/</span> Wishlist</div>
    <div className="store-page-heading"><span className="section-kicker">Your saved pieces</span><h1 className="section-title">The ones you love.</h1><p className="section-intro">Keep your favourites close and come back whenever you&apos;re ready.</p></div>
    {!ready ? <p role="status">Loading your wishlist…</p> : error ? <p className="account-alert account-error" role="alert">{error}</p> : !signedIn ? <div className="account-no-orders"><Heart size={24}/><p>Sign in to see and save your favourite pieces.</p><Link className="button-dark" href="/account/signin?next=%2Fwishlist">Sign in</Link></div> : savedProducts.length ? <><p className="catalog-result-count">{savedProducts.length} saved {savedProducts.length === 1 ? 'piece' : 'pieces'}</p><div className="product-grid">{savedProducts.map((product) => <ProductCard key={product.id} product={product} />)}</div></> : <div className="account-no-orders"><Heart size={24}/><p>Your wishlist is waiting for its first favourite.</p><Link className="text-link" href="/products"><ShoppingBag size={15}/> Explore the collection</Link></div>}
  </main></>
}

'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Heart, Menu, ShoppingBag, UserRound, X } from 'lucide-react'
import { useCart } from '@/components/storefront/cart-store'
import CartDrawer from '@/components/storefront/cart-drawer'

const productLink = '/products'
const saleLink = '/sale'
const categories = ['Clothing', 'Bags', 'Accessories']
const categoryLink = (name: string) => `${productLink}?category=${name}`

export default function StoreHeader() {
  const { count, openDrawer } = useCart()
  const [open, setOpen] = useState(false)
  const [shopOpen, setShopOpen] = useState(false)

  return <>
    <div className="announcement">Complimentary shipping over ₹699 · A free gift on orders over ₹999</div>

    <header className="site-header oro-header">
      <div className="header-main oro-header-main">
        <button
          className="mobile-menu"
          type="button"
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>

        <Link className="brand serif" href="/" aria-label="ORO home">ORO</Link>

        <nav className="header-nav multi-nav oro-desktop-nav" aria-label="Main navigation">
          <div className="nav-group oro-nav-group">
            <Link href={productLink} prefetch className="oro-nav-trigger">Shop <span>⌄</span></Link>

            <div className="oro-mega-menu">
              <div className="oro-mega-column">
                <span className="oro-mega-heading">Explore the collection</span>
                <Link href={productLink} prefetch>All products</Link>
                {categories.map((name) => <Link key={name} href={categoryLink(name)}>{name}</Link>)}
              </div>

              <div className="oro-mega-column">
                <span className="oro-mega-heading">Good to know</span>
                <Link href={saleLink} prefetch>Sale — all marked-down pieces</Link>
                <Link href="/shipping">Shipping &amp; returns</Link>
                <Link href="/about">Our story</Link>
              </div>

              <Link className="oro-mega-feature" href={categoryLink('Clothing')}>
                <img src="https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1000&q=85" alt="An effortless everyday outfit styled outdoors" loading="lazy" />
                <span>Shop <strong>the everyday edit</strong></span>
              </Link>

              <Link className="oro-mega-feature" href={categoryLink('Bags')}>
                <img src="https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=1000&q=85" alt="A structured leather handbag in a warm neutral tone" loading="lazy" />
                <span>Find your <strong>everyday carry</strong></span>
              </Link>
            </div>
          </div>

          <Link href="/about" prefetch>Our story</Link>
          <Link href={saleLink} prefetch>Sale</Link>
        </nav>

        <div className="header-actions">
          <Link className="icon-action" href="/wishlist" aria-label="Wishlist"><Heart size={18} /></Link>
          <Link className="icon-action" href="/account" aria-label="My account">
            <UserRound size={18} />
          </Link>
          <button className="icon-action bag-link" type="button" onClick={openDrawer} aria-label={`Shopping bag, ${count} ${count === 1 ? 'item' : 'items'}`}>
            <ShoppingBag size={18} />
            <span className="action-label">Bag</span>
            <span className="bag-count">{count}</span>
          </button>
        </div>
      </div>

      {open && (
        <div className="oro-mobile-panel">
          <div className="oro-mobile-panel-inner">
            <div className="oro-mobile-links">
              <button
                type="button"
                className="oro-mobile-row"
                aria-expanded={shopOpen}
                onClick={() => setShopOpen((value) => !value)}
              >
                Shop <span>{shopOpen ? '−' : '+'}</span>
              </button>

              {shopOpen && (
                <div className="oro-mobile-submenu">
                  <Link href={productLink} prefetch onClick={() => setOpen(false)}>All products</Link>
                  {categories.map((name) => <Link key={name} href={categoryLink(name)} onClick={() => setOpen(false)}>{name}</Link>)}
                </div>
              )}

              <Link className="oro-mobile-row" href="/about" prefetch onClick={() => setOpen(false)}>Our story <span>↗</span></Link>
              <Link className="oro-mobile-row" href={saleLink} onClick={() => setOpen(false)}>Sale <span>↗</span></Link>
            </div>

            <div className="oro-mobile-quicklinks">
              <span>Shop by category</span>
              {categories.map((name) => <Link key={name} href={categoryLink(name)} onClick={() => setOpen(false)}>{name}</Link>)}
            </div>
          </div>
        </div>
      )}
    </header>
    <CartDrawer />
  </>
}

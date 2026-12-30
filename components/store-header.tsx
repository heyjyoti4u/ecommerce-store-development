'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Heart, Menu, Search, ShoppingBag, UserRound, X } from 'lucide-react'
import { useCart } from '@/components/storefront/cart-store'
import CartDrawer from '@/components/storefront/cart-drawer'

const productLink = '/products'
const saleLink = '/sale'
const categories = ['Clothing', 'Bags', 'Accessories']
const categoryLink = (name: string) => `${productLink}?category=${name}`

/** The menu grows out of the word that opened it. */
function setMenuOrigin(group: HTMLElement) {
  const menu = group.querySelector<HTMLElement>('.oro-mega-menu')
  const trigger = group.querySelector<HTMLElement>('.oro-nav-trigger')
  if (!menu || !trigger) return
  const box = trigger.getBoundingClientRect()
  menu.style.setProperty('--origin-x', `${box.left + box.width / 2 - menu.getBoundingClientRect().left}px`)
}

export default function StoreHeader() {
  const { count, openDrawer } = useCart()
  const [open, setOpen] = useState(false)
  const [shopOpen, setShopOpen] = useState(false)
  const [menuUsed, setMenuUsed] = useState(false)
  const home = usePathname() === '/'
  const [scrolled, setScrolled] = useState(false)

  // The home page header floats clear over the hero until the page moves.
  useEffect(() => {
    if (!home) return
    const update = () => setScrolled(window.scrollY > 40)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [home])

  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])

  return <>
    <a className="skip-link" href="#content">Skip to content</a>
    <div className="announcement">Free shipping from ₹699 · A free gift from ₹999</div>

    <header className={`site-header oro-header ${home && !scrolled && !open ? 'is-clear' : ''}`}>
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
          <div className="nav-group oro-nav-group" onPointerEnter={(event) => { setMenuUsed(true); setMenuOrigin(event.currentTarget) }} onFocus={() => setMenuUsed(true)}>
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
                {menuUsed && <img src="https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=600&q=75" alt="An effortless everyday outfit styled outdoors" />}
                <span>Shop <strong>the everyday edit</strong></span>
              </Link>

              <Link className="oro-mega-feature" href={categoryLink('Bags')}>
                {menuUsed && <img src="https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=600&q=75" alt="A structured leather handbag in a warm neutral tone" />}
                <span>Find your <strong>everyday carry</strong></span>
              </Link>
            </div>
          </div>

          <Link href="/about" prefetch>Our story</Link>
          <Link href={saleLink} prefetch>Sale</Link>
        </nav>

        <div className="header-actions">
          <a className="icon-action" href="/products?search=1" aria-label="Search"><Search size={18} /></a>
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
    <span id="content" tabIndex={-1} />
    <CartDrawer />
  </>
}

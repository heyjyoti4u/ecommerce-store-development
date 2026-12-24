'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useState, type FormEvent } from 'react'
import { ArrowRight, ArrowUpRight, Check, Heart, Play, Sparkles, Truck } from 'lucide-react'
import type { Product } from '@/lib/store-products'
import StoreHeader from '@/components/store-header'
import ProductCard from '@/components/storefront/product-card'
import InstallAppButton from '@/components/storefront/install-app-button'

const categories = ['Everything', 'Clothing', 'Bags', 'Accessories']
const reelPreviews = [
  { image: '/product-linen-dress.png', alt: 'Ivory linen dress styled for an everyday outing', title: 'The easy outfit, on repeat' },
  { image: '/product-carryall.png', alt: 'Soft tan everyday carryall bag', title: 'One bag, all day' },
  { image: '/product-poplin-shirt.png', alt: 'Relaxed white cotton shirt with a soft drape', title: 'A softer kind of staple' },
]

const isBestseller = (product: Product) => /^best[ -]?sellers?$/i.test(product.badge?.trim() ?? '')

export default function Storefront({ products }: { products: Product[] }) {
  const [category, setCategory] = useState('Everything')
  const [email, setEmail] = useState('')
  const [subscribing, setSubscribing] = useState(false)
  const [newsletterMessage, setNewsletterMessage] = useState('')

  // Bestsellers first; other pieces fill the row when there are fewer than four.
  const visibleProducts = useMemo(() => products
    .filter((product) => category === 'Everything' || product.category === category)
    .sort((a, b) => Number(isBestseller(b)) - Number(isBestseller(a)))
    .slice(0, 4), [products, category])

  function jumpToShop(nextCategory?: string) {
    if (nextCategory) setCategory(nextCategory)
    document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' })
  }

  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubscribing(true)
    setNewsletterMessage('')
    try {
      const response = await fetch('/api/newsletter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'We could not add you just now.')
      setEmail('')
      setNewsletterMessage('You’re on the list. Keep an eye on your inbox.')
    } catch (cause) {
      setNewsletterMessage(cause instanceof Error ? cause.message : 'We could not add you just now.')
    } finally { setSubscribing(false) }
  }

  return (
    <main>
      <StoreHeader />

      <section id="top" className="hero" aria-label="New season collection">
        <Image className="hero-img" src="https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=2400&q=88" alt="A vibrant street-style fashion portrait in natural light" fill priority sizes="100vw" />
        <div className="hero-shade" />
        <div className="hero-copy">
          <span className="eyebrow">The everyday, a little more you</span>
          <h1>Pieces for the in-between.</h1>
          <p>Thoughtful clothes and little extras for wherever the day takes you. Made to wear on repeat, and love a little longer.</p>
          <button type="button" className="button-dark" onClick={() => jumpToShop()}>Find your everyday <ArrowRight size={15} /></button>
        </div>
        <span className="hero-note">The new season edit · 01 / 03</span>
      </section>

      <div className="promise-strip" aria-label="Our promises">
        <div className="promise-item"><Sparkles size={17} /> Considered, always</div><div className="promise-item"><Heart size={17} /> Made to wear on repeat</div><div className="promise-item"><Truck size={17} /> Free shipping at ₹699+</div><div className="promise-item"><Check size={17} /> Easy 7-day returns</div>
      </div>

      <section id="shop" className="section">
        <div className="section-head">
          <div><span className="section-kicker">A wardrobe, thoughtfully edited</span><h2 className="section-title">Meet your new regulars.</h2><p className="section-intro">A few good things to wear, carry, and keep close. Made for your real life, not just your saved folder.</p></div>
          <a className="text-link" href="#story">A note on the details <ArrowUpRight size={13} /></a>
        </div>
        <div className="category-row" role="group" aria-label="Filter by category">
          {categories.map((item) => <button key={item} type="button" className={`category-chip ${category === item ? 'is-active' : ''}`} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
        <div className="product-grid">
          {visibleProducts.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
        {visibleProducts.length === 0 && <p className="catalog-empty">New pieces are on their way. <Link className="text-link" href="/products">See the whole collection</Link></p>}
      </section>

      <section className="home-sale-callout" aria-label="Shop the ORO sale">
        <div><span className="section-kicker">A good find, for less</span><h2>Marked-down pieces, no code needed.</h2><p>Shop the ORO sale and enjoy complimentary shipping once your bag reaches ₹699.</p></div>
        <Link className="sale-callout-link" href="/sale">Explore the sale <ArrowRight size={14} /></Link>
      </section>

      <section className="collection-feature" aria-label="The considered everyday edit">
        <div className="collection-photo"><img src="https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&q=85" alt="Friends walking through the city in relaxed everyday outfits" loading="lazy" /></div>
        <div className="collection-copy"><span className="section-kicker">For the days that become stories</span><h2>Wear it your way. Then wear it again.</h2><p>Easy layers, tactile details, and just enough something. Our pieces are designed to leave room for you in the outfit.</p><button type="button" className="button-light" onClick={() => jumpToShop('Clothing')}>Shop clothing <ArrowRight size={14} /></button></div>
      </section>

      <section id="story" className="section">
        <div className="section-head"><div><span className="section-kicker">The good things are in the details</span><h2 className="section-title">A little more considered.</h2></div><p className="section-intro">We think the best pieces are the ones you reach for without thinking. Here are a few reasons you’ll keep reaching.</p></div>
        <div className="story-grid">
          <article className="story-card"><span className="story-number">01</span><h3>Easy on purpose</h3><p>Soft, breathable fabrics and lived-in shapes. Nothing precious, everything meant to be worn.</p></article>
          <article className="story-card"><span className="story-number">02</span><h3>Fewer, better details</h3><p>Thoughtful finishing, useful pockets, comfortable fits, and a quiet little twist where it counts.</p></article>
          <article className="story-card"><span className="story-number">03</span><h3>Made for your actual day</h3><p>From first coffee to last call, these are the pieces that move with you and make getting dressed feel easy.</p></article>
        </div>
      </section>

      <section className="editorial"><span className="eyebrow">Not just a once-in-a-while thing</span><h2>Everyday good, from the first wear.</h2><p>For the slow mornings, the nearly-late ones, and all the little things in between. That’s what we’re here for.</p><button type="button" className="button-light" onClick={() => jumpToShop()}>See what feels like you <ArrowRight size={14} /></button></section>
      <section className="reels-section" aria-labelledby="reels-title">
        <div className="reels-heading">
          <div><span className="section-kicker">A little ORO in motion</span><h2 id="reels-title">The everyday, on repeat.</h2></div>
          <p>Product stories, outfit ideas, and small details worth a second look. Our first reels are coming soon.</p>
        </div>
        <div className="reels-grid">
          {reelPreviews.map((reel) => (
            <article className="reel-card" key={reel.title}>
              <div className="reel-frame">
                <img src={reel.image} alt={reel.alt} loading="lazy" />
                <span className="reel-play" aria-hidden="true"><Play size={15} fill="currentColor" /></span>
                <span className="reel-coming-soon">Video coming soon</span>
              </div>
              <div className="reel-caption"><span>ORO · REEL PREVIEW</span><h3>{reel.title}</h3></div>
            </article>
          ))}
        </div>
      </section>
      <section className="newsletter"><h2>Letters, not noise.</h2><p>A first look at new things and little notes from us.</p><form className="newsletter-form" onSubmit={subscribe}><input name="newsletter-email" type="email" required autoComplete="email" aria-label="Email address" placeholder="Your email address" value={email} onChange={(event) => setEmail(event.target.value)} /><button type="submit" disabled={subscribing}>{subscribing ? 'Adding…' : 'Count me in'} <ArrowRight size={13} /></button></form>{newsletterMessage && <p role="status">{newsletterMessage}</p>}</section>
      <footer className="footer"><div className="footer-top"><div><a className="footer-brand serif" href="#top">ORO</a><p className="footer-note">Thoughtful clothes and little extras for wherever the day takes you. From India, with a little love.</p><InstallAppButton /></div><div className="footer-col"><h3>Find your way</h3><Link href="/products">Shop all</Link><Link href="/products?category=Clothing">Clothing</Link><Link href="/products?category=Bags">Bags &amp; carry</Link><Link href="/products?category=Accessories">The little extras</Link></div><div className="footer-col"><h3>Here to help</h3><a href="mailto:hello@oro.store">Get in touch</a><Link href="/shipping">Shipping &amp; returns</Link><Link href="/account">Your orders</Link></div><div className="footer-col"><h3>About</h3><Link href="/about">Our story</Link><Link href="/sale">Sale</Link></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} ORO STUDIO. MADE TO BE WORN.</span><span>India · INR ₹</span></div></footer>
    </main>
  )
}

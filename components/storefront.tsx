'use client'

import { discountPercent, FREE_SHIPPING_THRESHOLD, FREE_GIFT_THRESHOLD } from '@/lib/promotions'
import { formatPrice } from '@/lib/store-products'
import Link from 'next/link'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowRight, Pause, Play, Tag, Truck, Gift, Banknote } from 'lucide-react'
import type { Product } from '@/lib/store-products'
import { isBestseller } from '@/lib/filters'
import StoreHeader from '@/components/store-header'
import ProductCard from '@/components/storefront/product-card'
import { banner, duo, faqs, gifts, lookbook, slides, tiles } from '@/lib/home-content'

const categories = ['Everything', 'Clothing', 'Bags', 'Accessories']
const priceLinks = [['Under ₹1,000', 'under-1000'], ['₹1,000 – 1,999', '1000-1999'], ['₹2,000 – 2,999', '2000-2999'], ['₹3,000 +', '3000-up']]

function Hero() {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    if (!playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setIndex((value) => (value + 1) % slides.length), 5500)
    return () => clearInterval(timer)
  }, [playing, index])

  return <section className="hm-hero" aria-label="Featured collections">
    {slides.map((slide, i) => <div key={slide.title} className={`hm-slide ${i === index ? 'is-on' : ''}`} aria-hidden={i !== index} inert={i !== index}>
      <img src={slide.image} alt="" loading={i ? 'lazy' : 'eager'} />
      <div className="hm-slide-copy">
        {i === 0 ? <h1>{slide.title}</h1> : <h2>{slide.title}</h2>}
        <p>{slide.line}</p>
        <Link className="hm-link" href={slide.href}>{slide.cta}</Link>
      </div>
    </div>)}
    <div className="hm-dots">
      {slides.map((slide, i) => <button key={slide.title} type="button" aria-label={`Show ${slide.title}`} aria-pressed={i === index} onClick={() => setIndex(i)} />)}
      <button type="button" className="hm-pause" aria-label={playing ? 'Pause slideshow' : 'Play slideshow'} onClick={() => setPlaying((value) => !value)}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>
    </div>
  </section>
}

export default function Storefront({ products }: { products: Product[] }) {
  const [category, setCategory] = useState('Everything')
  const [email, setEmail] = useState('')
  const [subscribing, setSubscribing] = useState(false)
  const [newsletterMessage, setNewsletterMessage] = useState('')

  // Bestsellers first; other pieces fill the row when there are fewer than four.
  const best = useMemo(() => products
    .filter((product) => category === 'Everything' || product.category === category)
    .sort((a, b) => Number(isBestseller(b)) - Number(isBestseller(a)))
    .slice(0, 4), [products, category])

  // Each category shows one of its own products; "Everything" takes the last so it differs.
  const tileImage = (item: string) => (item === 'Everything' ? products[products.length - 1] : products.find((product) => product.category === item))?.image

  const topDiscount = Math.max(0, ...products.map((product) => discountPercent(product.price, product.oldPrice)))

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
    <main className="hm">
      <StoreHeader />
      <Hero />

      <div className="hm-offers" aria-label="Current offers">
        {topDiscount > 0 && <Link href="/sale" className="is-sale"><Tag size={20} /><strong>Up to {topDiscount}% off</strong><span>Shop the sale →</span></Link>}
        <Link href="/products"><Truck size={20} /><strong>Free shipping</strong><span>On orders from {formatPrice(FREE_SHIPPING_THRESHOLD)}</span></Link>
        <Link href="/products"><Gift size={20} /><strong>Free gift</strong><span>Choose one at {formatPrice(FREE_GIFT_THRESHOLD)}</span></Link>
        <Link href="/shipping"><Banknote size={20} /><strong>Cash on delivery</strong><span>With 7-day returns</span></Link>
      </div>

      <section className="hm-statement">
        <h2>Clothes you can live in</h2>
        <div><p>Good things shouldn’t wait for an occasion. We make pieces for slow mornings, nearly-late ones, and everything in between.</p><p>Easy shapes, useful details, and prices shown in rupees with nothing hidden.</p><Link className="hm-link" href="/about">About us</Link></div>
      </section>

      <section className="hm-duo" aria-label="Shop by collection">
        {duo.map((item) => <Link key={item.title} href={item.href} className="hm-cover"><img src={item.image} alt="" loading="lazy" /><span><strong>{item.title}</strong><em>Shop now</em></span></Link>)}
      </section>

      <section className="hm-tiles" aria-label="Categories">
        {tiles.map((tile) => <Link key={tile.title} href={tile.href} className="hm-tile"><img src={tile.image} alt="" loading="lazy" /><span>{tile.title}</span></Link>)}
      </section>

      <section id="shop" className="hm-block">
        <div className="hm-head"><h2>Best sellers</h2><Link className="hm-link" href="/products">View all</Link></div>
        <div className="cat-tiles" role="group" aria-label="Filter by category">
          {categories.map((item) => <button key={item} type="button" className={category === item ? 'is-active' : ''} aria-pressed={category === item} onClick={() => setCategory(item)}>
            <span>{item}</span>
            {tileImage(item) && <img src={tileImage(item)} alt="" loading="lazy" />}
          </button>)}
        </div>
        <div className="product-grid">{best.map((product) => <ProductCard key={product.id} product={product} />)}</div>
        {best.length === 0 && <p className="catalog-empty">New pieces are on their way. <Link className="hm-link" href="/products">See the whole collection</Link></p>}
      </section>

      <section className="hm-banner">
        <img src={banner} alt="" loading="lazy" />
        <div><h2>The sale is on</h2><p>Marked-down pieces. No code needed.</p><Link className="hm-link" href="/sale">Shop sale</Link></div>
      </section>

      <section className="hm-prices" aria-label="Shop by price">
        <h2>Shop by price</h2>
        <div>{priceLinks.map(([label, id]) => <Link key={id} href={`/products?price=${id}`}>{label}</Link>)}</div>
      </section>

      <section className="hm-gifts">
        <div><h2>A gift from us</h2><p>Spend ₹999 and pick one of these, free. Add it from your bag.</p><Link className="hm-link" href="/products">Start shopping</Link></div>
        <ul>{gifts.map((gift) => <li key={gift.name}><img src={gift.image} alt="" loading="lazy" /><span>{gift.name}</span></li>)}</ul>
      </section>

      <section className="hm-block hm-looks-block">
        <div className="hm-head"><h2>The lookbook</h2></div>
        <div className="hm-rail hm-looks">{lookbook.map((image) => <img key={image} src={image} alt="" loading="lazy" />)}</div>
      </section>

      <section className="hm-services" aria-label="Why shop with us">
        <div><h3>Free shipping</h3><p>On every order of ₹699 or more.</p></div>
        <div><h3>7-day returns</h3><p>Changed your mind? Tell us within a week.</p></div>
        <div><h3>Pay your way</h3><p>Cash on delivery, UPI or card.</p></div>
        <div><h3>Real people</h3><p>Orders are confirmed with you on WhatsApp.</p></div>
      </section>

      <section className="hm-faq">
        <h2>Good to know</h2>
        <div>{faqs.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
      </section>

      <section className="newsletter"><h2>Letters, not noise.</h2><p>A first look at new things and little notes from us.</p><form className="newsletter-form" onSubmit={subscribe}><input name="newsletter-email" type="email" required autoComplete="email" aria-label="Email address" placeholder="Your email address" value={email} onChange={(event) => setEmail(event.target.value)} /><button type="submit" disabled={subscribing}>{subscribing ? 'Adding…' : 'Count me in'} <ArrowRight size={13} /></button></form>{newsletterMessage && <p role="status">{newsletterMessage}</p>}</section>
    </main>
  )
}

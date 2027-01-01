'use client'

import Link from 'next/link'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import ProductCard from '@/components/storefront/product-card'
import LookTile from '@/components/storefront/look-tile'
import type { LookCampaign } from '@/lib/look'
import type { Product } from '@/lib/store-products'
import { activeFilterCount, filterProducts, noFilters, priceBands, sortOptions, sortProducts, type Filters, type SortId } from '@/lib/filters'
import { getColorSwatch } from '@/lib/color-swatches'
import EmptyState from '@/components/empty-state'

const categories = ['Everything', 'Clothing', 'Bags', 'Accessories']
const pageSize = 24
const unique = (values: string[]) => [...new Set(values)]

export default function ProductCatalog({ products, initialCategory = 'Everything', linked = false, campaigns = [] }: { products: Product[]; initialCategory?: string; linked?: boolean; campaigns?: LookCampaign[] }) {
  const [category, setCategory] = useState(categories.includes(initialCategory) ? initialCategory : 'Everything')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortId>('featured')
  const [filters, setFilters] = useState<Filters>(noFilters)
  const [open, setOpen] = useState(false)
  // On phones the panel covers the screen, so sections start closed.
  const [compact, setCompact] = useState(false)
  const [shown, setShown] = useState(pageSize)
  const search = useRef<HTMLInputElement>(null)

  // Links from the header and the home page open the shop already searching or filtered.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const price = priceBands.find((band) => band.id === params.get('price'))
    if (price) setFilters({ ...noFilters, prices: [price.id] })
    if (params.has('search')) search.current?.focus()
  }, [])

  const inCategory = useMemo(() => products.filter((product) => category === 'Everything' || product.category === category), [products, category])
  const sizes = useMemo(() => unique(inCategory.flatMap((product) => product.sizes)), [inCategory])
  const colors = useMemo(() => unique(inCategory.flatMap((product) => product.colors)), [inCategory])
  const visible = useMemo(() => {
    const text = query.trim().toLocaleLowerCase()
    const matching = filterProducts(inCategory, filters).filter((product) => !text || `${product.name} ${product.category}`.toLocaleLowerCase().includes(text))
    return sortProducts(matching, sort)
  }, [inCategory, filters, query, sort])
  const active = activeFilterCount(filters)
  // Looks belong to browsing: a search or a filter shows matching products only.
  const looks = query.trim() || active ? [] : campaigns.filter((look) => look.collections.includes(category))
  const page = visible.slice(0, shown)
  // A look goes after its row of four (two rows of two on phones), or at the end of a short list.
  const looksAt = (index: number) => looks.filter((look) => Math.min(look.afterRow * 4, page.length) === index).map((look) => <LookTile key={look.id} look={look} products={products} />)

  const toggle = (group: 'prices' | 'sizes' | 'colors', value: string) => setFilters((current) => ({ ...current, [group]: current[group].includes(value) ? current[group].filter((item) => item !== value) : [...current[group], value] }))
  const check = (label: string, checked: boolean, onChange: () => void, swatch?: string) => <label className="filter-option" key={label}><input type="checkbox" checked={checked} onChange={onChange} />{swatch && <i style={{ background: swatch }} aria-hidden="true" />}{label}</label>

  return <div className="catalog">
    {/* Same photo tag banner as home Best sellers — mobile/tablet only (<=768px), hidden on PC */}
    <div className="cat-tiles shop-cat-tiles" role="group" aria-label="Filter by category">
      {categories.map((name) => {
        const tileImage = (name === 'Everything' ? products[products.length - 1] : products.find((product) => product.category === name))?.image
        const activeTile = category === name
        return linked
          ? <Link key={name} href={name === 'Everything' ? '/products' : `/products?category=${name}`} scroll={false} className={activeTile ? 'is-active' : ''} aria-current={activeTile ? 'page' : undefined}><span>{name}</span>{tileImage && <img src={tileImage} alt="" loading="lazy" />}</Link>
          : <button key={name} type="button" className={activeTile ? 'is-active' : ''} aria-pressed={activeTile} onClick={() => { setCategory(name); setFilters(noFilters) }}><span>{name}</span>{tileImage && <img src={tileImage} alt="" loading="lazy" />}</button>
      })}
    </div>

    <div className="catalog-toolbar">
      <button type="button" className="filter-toggle" aria-expanded={open} aria-controls="catalog-filters" onClick={() => { setCompact(window.matchMedia('(max-width: 860px)').matches); setOpen((value) => !value) }}>
        <span className="wide-only">{open ? 'Hide filters' : 'Show filters'}</span><span className="narrow-only">Filter + Sort</span>{active > 0 && ` (${active})`} <SlidersHorizontal size={14} />
      </button>
      <input ref={search} className="catalog-search-input" type="search" aria-label="Search collection" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" />
      <p className="catalog-result-count" aria-live="polite">{visible.length} {visible.length === 1 ? 'Result' : 'Results'}</p>
      <select className="catalog-sort" aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value as SortId)}>
        {sortOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
    </div>

    <div className={`catalog-body ${open ? 'has-filters' : ''}`}>
      {open && <aside className="catalog-filters" id="catalog-filters" aria-label="Filters">
        <div className="filter-head"><strong>Filters</strong><button type="button" onClick={() => setOpen(false)} aria-label="Close filters"><X size={18} /></button></div>
        <details className="filter-sort narrow-only" open><summary>Sort by</summary>
          {sortOptions.map((option) => <label className="filter-option" key={option.id}><input type="radio" name="sort" checked={sort === option.id} onChange={() => setSort(option.id)} />{option.label}</label>)}
        </details>
        <details open={!compact}><summary>Highlights</summary>
          {check('Best selling', filters.bestsellers, () => setFilters((current) => ({ ...current, bestsellers: !current.bestsellers })))}
          {check('On sale', filters.onSale, () => setFilters((current) => ({ ...current, onSale: !current.onSale })))}
          {check('In stock only', filters.inStock, () => setFilters((current) => ({ ...current, inStock: !current.inStock })))}
        </details>
        <details open={!compact}><summary>Price</summary>{priceBands.map((band) => check(band.label, filters.prices.includes(band.id), () => toggle('prices', band.id)))}</details>
        {sizes.length > 0 && <details open={!compact}><summary>Size</summary>{sizes.map((size) => check(size, filters.sizes.includes(size), () => toggle('sizes', size)))}</details>}
        {colors.length > 0 && <details open={!compact}><summary>Colour</summary>{colors.map((color) => check(color, filters.colors.includes(color), () => toggle('colors', color), getColorSwatch(color)))}</details>}
        <div className="filter-actions">
          <button type="button" className="filter-clear" disabled={!active} onClick={() => setFilters(noFilters)}>Clear all</button>
          <button type="button" className="button-dark filter-apply" onClick={() => setOpen(false)}>View {visible.length} {visible.length === 1 ? 'product' : 'products'}</button>
        </div>
      </aside>}
      <div className="catalog-results">
        <h2 className="sr-only">Products</h2>
        {visible.length ? <div className="product-grid has-looks">{page.map((product, index) => <Fragment key={product.id}>{looksAt(index)}<ProductCard product={product} eager={index < 4} /></Fragment>)}{looksAt(page.length)}</div>
          : products.length === 0
          ? <EmptyState title="Nothing here just yet" text="New pieces are on the way." action={{ label: 'Go to the home page', href: '/' }} />
          : <EmptyState title="No pieces match" text="Try a different search or remove a filter." action={{ label: 'Clear filters', onClick: () => { setFilters(noFilters); setQuery('') } }} />}
        {visible.length > shown && <button type="button" className="filter-toggle catalog-more" onClick={() => setShown((value) => value + pageSize)}>Show more</button>}
      </div>
    </div>
  </div>
}

/** Grey placeholders in the shape of what is loading, so nothing jumps when it arrives. */
function Frame({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="skeleton-frame" role="status" aria-busy="true"><span className="sr-only">{label}</span><div aria-hidden="true">{children}</div></div>
}

export function ProductGridSkeleton({ count = 8, label = 'Loading products' }: { count?: number; label?: string }) {
  return <Frame label={label}><div className="product-grid">{Array.from({ length: count }, (_, index) => <div key={index}>
    <div className="skeleton skeleton-photo" /><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line short" />
  </div>)}</div></Frame>
}

export function LinesSkeleton({ rows = 3, label = 'Loading' }: { rows?: number; label?: string }) {
  return <Frame label={label}>{Array.from({ length: rows }, (_, index) => <div className="skeleton-row" key={index}>
    <div className="skeleton skeleton-thumb" /><div><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line short" /></div>
  </div>)}</Frame>
}

export function FormSkeleton({ label = 'Loading' }: { label?: string }) {
  return <Frame label={label}><div className="skeleton-form">{Array.from({ length: 8 }, (_, index) => <div className="skeleton skeleton-input" key={index} />)}</div></Frame>
}

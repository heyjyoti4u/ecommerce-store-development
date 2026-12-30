'use client'

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

/** A row of tabs with one highlight that slides to whichever has aria-pressed="true". */
export default function Glide({ className = '', label, active, children }: { className?: string; label?: string; active: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [style, setStyle] = useState<CSSProperties | null>(null)
  const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

  useIsoLayoutEffect(() => {
    const row = ref.current
    if (!row) return
    const measure = () => {
      const item = row.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (item) setStyle({ width: item.offsetWidth, height: item.offsetHeight, transform: `translate(${item.offsetLeft}px, ${item.offsetTop}px)` })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    row.querySelectorAll('button').forEach((button) => observer.observe(button))
    return () => observer.disconnect()
  }, [active])

  return <div ref={ref} className={`glide ${className}`} role={label ? 'group' : undefined} aria-label={label} data-ready={style ? '' : undefined}>
    {style && <span className="glide-mark" style={style} aria-hidden="true" />}
    {children}
  </div>
}

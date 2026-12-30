'use client'

import { useId } from 'react'

const heart = 'M12 20.5C5.5 16 2.5 12.4 2.5 8.8 2.5 6 4.7 3.8 7.4 3.8c1.9 0 3.6 1.1 4.6 2.7 1-1.6 2.7-2.7 4.6-2.7 2.7 0 4.9 2.2 4.9 5 0 3.6-3 7.2-9.5 11.7Z'

/** A heart that fills from the bottom with a moving wave. */
export default function LiquidHeart({ filled, size = 17 }: { filled: boolean; size?: number }) {
  const clip = 'heart' + useId().replace(/[^a-zA-Z0-9]/g, '')
  return <svg className={`liquid-heart ${filled ? 'is-full' : ''}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <clipPath id={clip}><path d={heart} /></clipPath>
    <g clipPath={`url(#${clip})`}>
      <g className="liquid-level"><path className="liquid-wave" fill="currentColor" d="M-24 3q6-3 12 0t12 0t12 0t12 0t12 0V30H-24Z" /></g>
    </g>
    <path d={heart} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
}

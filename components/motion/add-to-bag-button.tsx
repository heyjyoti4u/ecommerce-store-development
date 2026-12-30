'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'

/** Adds at once, so leaving the page loses nothing; then fills, ticks and calls onDone. */
export default function AddToBagButton({ className, disabled, onAdd, onDone, children }: { className: string; disabled?: boolean; onAdd: () => void; onDone: () => void; children: ReactNode }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(window.clearTimeout), [])

  function start() {
    if (state !== 'idle') return
    onAdd()
    setState('busy')
    timers.current = [
      window.setTimeout(() => setState('done'), 420),
      window.setTimeout(() => { setState('idle'); onDone() }, 750),
    ]
  }

  return <button type="button" className={`${className} progress-button is-${state}`} disabled={disabled} aria-busy={state === 'busy'} onClick={start}>
    {state === 'done' ? <><Check size={16} /> Added</> : state === 'busy' ? 'Adding…' : children}
  </button>
}

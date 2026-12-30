'use client'

import { useEffect } from 'react'

/** Main buttons lean a few pixels toward a mouse pointer. Touch screens are left alone. */
export default function Magnetic() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return
    let held: HTMLElement | null = null
    const release = () => { if (held) held.style.translate = ''; held = null }
    const move = (event: PointerEvent) => {
      const button = (event.target as Element | null)?.closest?.<HTMLElement>('.button-dark:not(:disabled)') ?? null
      if (button !== held) release()
      if (!button) return
      held = button
      const box = button.getBoundingClientRect()
      const pull = (offset: number) => Math.max(-6, Math.min(6, offset * 0.18))
      button.style.translate = `${pull(event.clientX - box.left - box.width / 2)}px ${pull(event.clientY - box.top - box.height / 2)}px`
    }
    document.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', release)
    return () => { release(); document.removeEventListener('pointermove', move); document.documentElement.removeEventListener('pointerleave', release) }
  }, [])
  return null
}

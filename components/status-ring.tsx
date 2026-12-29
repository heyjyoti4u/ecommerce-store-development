/** A spinning arrow while waiting, which becomes a green tick or a red cross. */
export default function StatusRing({ state = 'loading', label }: { state?: 'loading' | 'success' | 'error'; label?: string }) {
  return <span className={`status-ring ${state}`} role={label ? 'status' : undefined} aria-label={label}>
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {state === 'loading' ? <><path d="M9.5 24A24 24 0 1 1 17 50" /><path d="M18 60L17 50l10-1" /></>
        : <><circle cx="32" cy="32" r="25" /><path className="status-ring-mark" pathLength="1" d={state === 'success' ? 'M20 33l8 8 16-17' : 'M22 22l20 20M42 22L22 42'} /></>}
    </svg>
  </span>
}

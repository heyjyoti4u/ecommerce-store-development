'use client'

import { useEffect, useRef } from 'react'

type Props = { title: string; text: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void; onClose: () => void }

export default function ConfirmDialog({ title, text, confirmLabel, cancelLabel, onConfirm, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  // The native dialog keeps focus inside and closes on Escape.
  return <dialog ref={ref} className="confirm-dialog" aria-labelledby="confirm-title" onClose={onClose} onClick={(event) => { if (event.target === ref.current) onClose() }}>
    <div>
      <h2 id="confirm-title">{title}</h2>
      <p>{text}</p>
      <div className="confirm-dialog-actions">
        <button type="button" className="confirm-dialog-keep" autoFocus onClick={onClose}>{cancelLabel}</button>
        <button type="button" className="button-dark" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </div>
  </dialog>
}

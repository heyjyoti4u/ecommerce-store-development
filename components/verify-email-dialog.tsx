'use client'

import { useEffect, useRef } from 'react'
import StatusRing from '@/components/status-ring'

export type VerifyState = 'waiting' | 'verified' | 'failed'
type Props = { state: VerifyState; email: string; resending: boolean; onResend: () => void; onChangeEmail: () => void; onClose: () => void }

export default function VerifyEmailDialog({ state, email, resending, onResend, onChangeEmail, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  const title = state === 'verified' ? 'Verification successful' : state === 'failed' ? 'Could not confirm your email' : 'Waiting for verification'
  return <dialog ref={ref} className="confirm-dialog verify-dialog" aria-labelledby="verify-title" onClose={onClose}>
    <div>
      <StatusRing state={state === 'verified' ? 'success' : state === 'failed' ? 'error' : 'loading'} />
      <h2 id="verify-title" aria-live="polite">{title}</h2>
      <p>{state === 'verified' ? 'Your email is confirmed. You can place your order now.'
        : state === 'failed' ? `We could not confirm ${email}. Send the link again, or close this and check the address.`
        : `Open the link we sent to ${email}. Check spam too. This updates by itself.`}</p>
      <div className="confirm-dialog-actions">
        {state === 'verified' ? <button type="button" className="confirm-dialog-yes" onClick={onClose}>OK</button> : <>
          <button type="button" className="confirm-dialog-keep" onClick={onClose}>Close</button>
          <button type="button" className="confirm-dialog-yes" disabled={resending} onClick={onResend}>{resending ? 'Sending…' : 'Resend email'}</button>
        </>}
      </div>
      {state !== 'verified' && <button type="button" className="verify-change" onClick={onChangeEmail}>Wrong email? Change it</button>}
    </div>
  </dialog>
}

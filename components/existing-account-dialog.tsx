'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { UserRound } from 'lucide-react'
import { getFirebaseAuth, getFirebaseEmailErrorMessage } from '@/lib/firebase/client'

/** Shown when a guest's email already has an account. Their bag and typed details are kept. */
export default function ExistingAccountDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])

  async function sendLink() {
    setSending(true); setError('')
    try {
      await (await getFirebaseAuth()).sendPasswordResetEmail(email)
      setSent(true)
    } catch (cause) {
      setError(getFirebaseEmailErrorMessage(cause, 'reset'))
    } finally { setSending(false) }
  }

  return <dialog ref={ref} className="confirm-dialog existing-dialog" aria-labelledby="existing-title" onClose={onClose}>
    <div>
      <span className="existing-icon" aria-hidden="true"><UserRound size={26} /></span>
      <h2 id="existing-title">You already have an account</h2>
      <p><strong>{email}</strong> is registered with ORO. Sign in to finish this order. Your bag and details are saved.</p>
      <Link className="existing-main" href="/account/signin?next=%2Fcheckout">Sign in and continue</Link>
      {sent
        ? <p className="existing-sent" role="status">Link sent. Open it, set a password, then tap “Sign in and continue”.</p>
        : <button type="button" className="existing-second" disabled={sending} onClick={() => void sendLink()}>{sending ? 'Sending…' : 'No password? Email me a link'}</button>}
      {error && <p className="checkout-error" role="alert">{error}</p>}
      <button type="button" className="verify-change" onClick={onClose}>Use a different email</button>
    </div>
  </dialog>
}

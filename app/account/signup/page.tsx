'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import StoreHeader from '@/components/store-header'
import { safeNextPath } from '@/lib/safe-redirect'
import { getFirebaseAuth, getFirebaseAuthErrorMessage, sendFirebaseVerificationEmail } from '@/lib/firebase/client'

export default function SignupPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function emailSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const auth = await getFirebaseAuth()
      const credential = await auth.createUserWithEmailAndPassword(email.trim().toLowerCase(), password)
      if (name.trim()) await credential.user.updateProfile({ displayName: name.trim() })
      let emailSendFailed = false
      try {
        await sendFirebaseVerificationEmail(credential.user)
      } catch (cause) {
        console.error('VERIFICATION_EMAIL_FAILED', (cause as { code?: string })?.code, cause)
        emailSendFailed = true
      }
      const next = safeNextPath(new URLSearchParams(location.search).get('next'))
      location.assign(`/account?verification=pending${emailSendFailed ? '&emailSendFailed=1' : ''}&next=${encodeURIComponent(next)}`)
    } catch (cause) {
      setError(getFirebaseAuthErrorMessage(cause, 'Could not create account.'))
    } finally {
      setBusy(false)
    }
  }

  return <><StoreHeader /><main className="store-page account-page"><div className="account-auth"><span className="section-kicker">Your ORO account</span><h1>Create account</h1>
    {error && <p className="account-alert account-error" role="alert">{error}</p>}
    {message && <p className="account-alert" role="status">{message}</p>}
    <form className="account-form" onSubmit={emailSignup}>
      <label className="form-field">Full name<input value={name} onChange={event => setName(event.target.value)} required autoComplete="name" /></label>
      <label className="form-field">Email address<input type="email" value={email} onChange={event => setEmail(event.target.value)} required autoComplete="email" /></label>
      <label className="form-field">Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} required minLength={8} autoComplete="new-password" /></label>
      <button className="button-dark full-width" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
    </form>
    <p className="detail-note auth-switch-note">Have an account? <Link className="auth-switch-link" href="/account/signin">Sign in</Link></p>
  </div></main></>
}

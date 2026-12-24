'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import StoreHeader from '@/components/store-header'
import { safeNextPath } from '@/lib/safe-redirect'
import { getFirebaseAuth, getFirebaseAuthErrorMessage, getFirebaseEmailErrorMessage, sendFirebaseVerificationEmail } from '@/lib/firebase/client'

export default function SigninPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function resetPassword() {
    const normalized = email.trim().toLowerCase()
    setError('')
    setMessage('')
    if (!normalized.includes('@') || !normalized.split('@')[1]?.includes('.')) {
      setError('Enter a valid email address first.')
      return
    }

    setBusy(true)
    try {
      const auth = await getFirebaseAuth()
      await auth.sendPasswordResetEmail(normalized)
      setMessage('If an account exists for that email, Firebase has sent a password reset link.')
    } catch (cause) {
      const code = (cause as { code?: string })?.code
      if (code === 'auth/user-not-found') setMessage('If an account exists for that email, Firebase has sent a password reset link.')
      else setError(getFirebaseEmailErrorMessage(cause, 'reset'))
    } finally {
      setBusy(false)
    }
  }

  async function emailSignin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const auth = await getFirebaseAuth()
      const credential = await auth.signInWithEmailAndPassword(email.trim().toLowerCase(), password)
      if (!credential.user.emailVerified) {
        let emailSendFailed = false
        try {
          await sendFirebaseVerificationEmail(credential.user)
        } catch {
          emailSendFailed = true
        }
        const next = safeNextPath(new URLSearchParams(location.search).get('next'))
        location.assign(`/account?verification=pending${emailSendFailed ? '&emailSendFailed=1' : ''}&next=${encodeURIComponent(next)}`)
        return
      }
      location.assign(safeNextPath(new URLSearchParams(location.search).get('next')))
    } catch (cause) {
      setError(getFirebaseAuthErrorMessage(cause, 'Could not sign in.'))
    } finally {
      setBusy(false)
    }
  }

  return <><StoreHeader /><main className="store-page account-page"><div className="account-auth"><span className="section-kicker">Welcome back</span><h1>Sign in</h1>
    {error && <p className="account-alert account-error" role="alert">{error}</p>}
    {message && <p className="account-alert" role="status">{message}</p>}
    <form className="account-form" onSubmit={emailSignin}>
      <label className="form-field">Email address<input type="email" value={email} onChange={event => setEmail(event.target.value)} required autoComplete="email" /></label>
      <label className="form-field">Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} required autoComplete="current-password" /></label>
      <button className="button-dark full-width" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <button type="button" className="verification-back" disabled={busy} onClick={() => void resetPassword()}>Forgot password?</button>
    </form>
    <p className="detail-note">New to ORO? <Link href="/account/signup">Create an account</Link></p>
  </div></main></>
}

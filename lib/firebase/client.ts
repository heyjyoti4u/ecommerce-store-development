'use client'

declare global {
  interface Window {
    firebase?: any
  }
}

let loading: Promise<any> | null = null

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`)
    if (existing?.dataset.loaded === 'true') return resolve()
    const script = existing ?? document.createElement('script')
    script.src = src
    script.async = true
    script.onload = () => { script.dataset.loaded = 'true'; resolve() }
    script.onerror = () => { script.remove(); reject(new Error('Firebase SDK could not be loaded. Check your network and try again.')) }
    if (!existing) document.head.appendChild(script)
  })
}

export async function getFirebaseAuth(): Promise<any> {
  if (typeof window === 'undefined') throw new Error('Firebase Authentication is available in the browser only.')
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  }
  if (!config.apiKey || !config.authDomain || !config.projectId || !config.appId) {
    throw new Error('Firebase web configuration is incomplete. Check the NEXT_PUBLIC_FIREBASE_* environment variables.')
  }
  loading ??= (async () => {
    await loadScript('https://www.gstatic.com/firebasejs/12.6.0/firebase-app-compat.js')
    await loadScript('https://www.gstatic.com/firebasejs/12.6.0/firebase-auth-compat.js')
    const firebase = window.firebase
    if (!firebase.apps.length) firebase.initializeApp(config)
    return firebase.auth()
  })().catch((cause) => {
    loading = null // allow a retry after a network failure
    throw cause
  })
  return loading
}

export async function sendFirebaseVerificationEmail(user: any, returnUrl = `${window.location.origin}/account?emailVerified=1`): Promise<boolean> {
  try {
    await user.sendEmailVerification({ url: returnUrl })
    return true
  } catch (cause) {
    const code = (cause as { code?: string } | null)?.code
    if (code !== 'auth/unauthorized-continue-uri' && code !== 'auth/invalid-continue-uri') throw cause
    await user.sendEmailVerification()
    return false
  }
}

export function getFirebaseEmailErrorMessage(cause: unknown, action: 'verification' | 'reset') {
  const error = cause as { code?: string; message?: string } | null
  const label = action === 'verification' ? 'verification' : 'password reset'
  if (error?.code === 'auth/too-many-requests') return 'Too many attempts. Wait a few minutes before requesting another email.'
  if (error?.code === 'auth/network-request-failed') return 'Firebase could not reach its email service. Check your connection and try again.'
  if (error?.code === 'auth/operation-not-allowed') return 'Email/password sign-in is disabled. Enable it in Firebase Console under Authentication > Sign-in method.'
  if (error?.code === 'auth/unauthorized-continue-uri' || error?.code === 'auth/invalid-continue-uri') {
    return 'Firebase rejected the return domain. Add this app domain under Firebase Authentication > Settings > Authorized domains.'
  }
  if (error?.message?.toLowerCase().includes('json')) {
    return `Firebase returned an invalid response while sending the ${label} email. Check Firebase Authentication > Templates, then try again.`
  }
  return `Firebase could not send the ${label} email${error?.code ? ` (${error.code})` : ''}. Check the Firebase Authentication email template and try again.`
}

/** Plain-language text for sign-in and sign-up failures. */
export function getFirebaseAuthErrorMessage(cause: unknown, fallback: string) {
  const code = (cause as { code?: string } | null)?.code
  if (code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials' || code === 'auth/wrong-password' || code === 'auth/user-not-found') return 'That email and password do not match. Try again or reset your password.'
  if (code === 'auth/email-already-in-use') return 'An account already exists for this email. Sign in instead.'
  if (code === 'auth/weak-password') return 'Choose a stronger password with at least 8 characters.'
  if (code === 'auth/too-many-requests') return 'Too many attempts. Wait a few minutes and try again.'
  if (code === 'auth/network-request-failed') return 'Check your connection and try again.'
  return fallback
}

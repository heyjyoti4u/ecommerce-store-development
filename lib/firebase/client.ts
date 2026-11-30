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
    script.onerror = () => reject(new Error('Firebase SDK could not be loaded. Check your network and try again.'))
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
  })()
  return loading
}

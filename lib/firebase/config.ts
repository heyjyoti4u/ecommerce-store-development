export type FirebasePublicConfig = {
  apiKey: string
  authDomain: string
  projectId: string
  appId: string
  storageBucket?: string
  messagingSenderId?: string
}

/**
 * Reads the public Firebase web-app configuration.
 *
 * This module deliberately does not initialize Firebase Auth yet. The existing
 * Supabase Auth/RLS flow is still active until the Firebase UID-to-commerce
 * identity migration and server-side token verification are deployed together.
 */
export function getFirebasePublicConfig(): FirebasePublicConfig {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID

  const missing = [
    !apiKey && 'NEXT_PUBLIC_FIREBASE_API_KEY',
    !authDomain && 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
    !projectId && 'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    !appId && 'NEXT_PUBLIC_FIREBASE_APP_ID',
  ].filter(Boolean)

  if (missing.length) {
    throw new Error(`Firebase is not configured. Missing: ${missing.join(', ')}`)
  }

  return {
    apiKey: apiKey!,
    authDomain: authDomain!,
    projectId: projectId!,
    appId: appId!,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || undefined,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || undefined,
  }
}

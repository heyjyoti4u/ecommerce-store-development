import 'server-only'

import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

const appName = 'oro-firebase-admin'

function getFirebaseAdminAuth() {
  const existingApp = getApps().find((app) => app.name === appName)
  if (existingApp) return getAuth(existingApp)

  // Verifying ID tokens only needs the project ID (Google's public keys are fetched over HTTPS).
  // Avoiding service-account credentials keeps this working on Cloudflare Workers.
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if (!projectId) throw new Error('Firebase project ID is not configured.')

  const app = initializeApp({ projectId }, appName)

  return getAuth(app)
}

export async function verifyFirebaseIdToken(token: string) {
  if (!token || token.length > 10_000) throw new Error('Invalid Firebase ID token.')
  const decoded = await getFirebaseAdminAuth().verifyIdToken(token)
  if (!decoded.uid || decoded.firebase?.sign_in_provider === 'anonymous') {
    throw new Error('A verified Firebase account is required.')
  }
  if (decoded.email && !decoded.email_verified) {
    throw new Error('Please verify your email address before continuing.')
  }
  return decoded
}

import 'server-only'

import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { withTimeout } from '../http.ts'

const appName = 'oro-firebase-admin'
const fallbackProjectId = 'orodevelopment-88742'

function getFirebaseAdminAuth() {
  const existingApp = getApps().find((app) => app.name === appName)
  if (existingApp) return getAuth(existingApp)

  // The Firebase project ID is public and is only used to verify token audience/signature.
  // Keep an environment override for deployments that use a different Firebase project.
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || fallbackProjectId
  const app = initializeApp({ projectId }, appName)

  return getAuth(app)
}

export async function verifyFirebaseIdToken(token: string) {
  if (!token || token.length > 10_000) throw new Error('Invalid Firebase ID token.')
  const decoded = await withTimeout(getFirebaseAdminAuth().verifyIdToken(token), 8_000, 'Sign-in check')
  if (!decoded.uid || decoded.firebase?.sign_in_provider === 'anonymous') {
    throw new Error('A verified Firebase account is required.')
  }
  if (decoded.email && !decoded.email_verified) {
    throw new Error('Please verify your email address before continuing.')
  }
  return decoded
}

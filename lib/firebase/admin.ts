import 'server-only'

import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

const appName = 'oro-firebase-admin'

function getFirebaseAdminAuth() {
  const existingApp = getApps().find((app) => app.name === appName)
  if (existingApp) return getAuth(existingApp)

  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  const privateKey = process.env.FIREBASE_PRIVATE_KEY

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error('Firebase Admin credentials are not configured.')
  }

  const app = initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey: privateKey.replace(/\\n/g, '\n'),
    }),
  }, appName)

  return getAuth(app)
}

export async function verifyFirebaseIdToken(token: string) {
  if (!token || token.length > 10_000) throw new Error('Invalid Firebase ID token.')
  const decoded = await getFirebaseAdminAuth().verifyIdToken(token, true)
  if (!decoded.uid || decoded.firebase?.sign_in_provider === 'anonymous') {
    throw new Error('A verified Firebase account is required.')
  }
  if (decoded.email && !decoded.email_verified) {
    throw new Error('Please verify your email address before continuing.')
  }
  return decoded
}

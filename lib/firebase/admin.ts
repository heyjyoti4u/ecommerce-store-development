import 'server-only'
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

let firebaseApp: App | undefined

function getFirebaseAdminApp() {
  if (firebaseApp) return firebaseApp
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  if (!raw) throw new Error('Firebase Admin is not configured. Add FIREBASE_SERVICE_ACCOUNT_JSON to the server environment.')
  let credentials: { project_id?: string; client_email?: string; private_key?: string }
  try { credentials = JSON.parse(raw) } catch { throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must contain valid service-account JSON.') }
  if (!credentials.project_id || !credentials.client_email || !credentials.private_key) {
    throw new Error('Firebase service-account JSON is missing project_id, client_email or private_key.')
  }
  firebaseApp = getApps().find((app) => app.name === 'oro-firebase-admin') ??
    initializeApp({ credential: cert({ projectId: credentials.project_id, clientEmail: credentials.client_email, privateKey: credentials.private_key.replace(/\\n/g, '\n') }) }, 'oro-firebase-admin')
  return firebaseApp
}

export function getFirebaseAdminAuth() {
  return getAuth(getFirebaseAdminApp())
}

export async function verifyFirebaseIdToken(token: string) {
  if (!token || token.length > 10_000) throw new Error('Invalid Firebase ID token.')
  const decoded = await getFirebaseAdminAuth().verifyIdToken(token, true)
  if (!decoded.uid || decoded.firebase?.sign_in_provider === 'anonymous') throw new Error('A verified Firebase account is required.')
  return decoded
}

export async function verifyFirebaseSessionCookie(cookie: string) {
  if (!cookie) return null
  try { return await getFirebaseAdminAuth().verifySessionCookie(cookie, true) }
  catch { return null }
}

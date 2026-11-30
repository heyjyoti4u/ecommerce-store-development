import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirebasePublicConfig } from '@/lib/firebase/config'

export function getFirebaseApp() {
  const config = getFirebasePublicConfig()
  return getApps().length ? getApp() : initializeApp(config)
}

export function getFirebaseAuth() {
  return getAuth(getFirebaseApp())
}

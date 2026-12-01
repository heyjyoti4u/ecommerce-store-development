import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getFirebaseAuth } from '@/lib/firebase/client'

let browserClient: SupabaseClient | null = null
const firebaseClients = new Map<string, SupabaseClient>()

function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || ! key) throw new Error('Supabase public project URL/key are missing from this deployment.')
  return { url, key }
}

export function getSupabaseBrowserClient() {
  if (!browserClient) {
    const { url, key } = getSupabasePublicConfig()
    browserClient = createClient(url, key, {
      accessToken: async () => {
        const auth = await getFirebaseAuth()
        const user = auth.currentUser
        return user ? user.getIdToken() : null
      },
    })
  }
  return browserClient
}

/**
 * Supabase client authenticated with the current Firebase ID token.
 * Supabase project must have Firebase configured under Authentication > Third-party Auth.
 */
export function getFirebaseSupabaseClient(firebaseUser: {
  uid: string
  getIdToken: (forceRefresh?: boolean) => Promise<string>
}) {
  const existing = firebaseClients.get(firebaseUser.uid)
  if (existing) return existing
  const { url, key } = getSupabasePublicConfig()
  const client = createClient(url, key, {
    accessToken: async () => firebaseUser.getIdToken(),
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  firebaseClients.set(firebaseUser.uid, client)
  return client
}

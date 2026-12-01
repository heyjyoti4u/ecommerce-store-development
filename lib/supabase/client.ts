import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getFirebaseAuth } from '@/lib/firebase/client'

let browserClient: SupabaseClient | null = null

export function getSupabaseBrowserClient() {
  // Vercel's Supabase integration prefixes variables with the integration name.
  // Keep the standard names as fallbacks for local development and manual setup.
  const url =
    process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL
  const key =
    process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) {
    throw new Error(
      'Supabase database access is unavailable because its public project URL and anon/publishable key are missing.'
    )
  }

  if (!browserClient) {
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

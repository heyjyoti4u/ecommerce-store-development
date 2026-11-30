import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getFirebaseAuth } from '@/lib/firebase/client'

let browserClient: SupabaseClient | null = null

export function getSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase database configuration is missing.')
  if (!browserClient) {
    browserClient = createClient(url, key, {
      accessToken: async () => {
        const user = getFirebaseAuth().currentUser
        return user ? await user.getIdToken() : undefined
      },
    })
  }
  return browserClient
}

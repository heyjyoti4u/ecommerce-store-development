import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Temporary launch diagnostic: reports which configuration names exist at RUNTIME.
// It never returns values. Delete this file once launch checks are finished.
const watched = [
  'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY',
  'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY',
  'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET',
]

export async function GET() {
  const present = Object.fromEntries(watched.map((name) => [name, Boolean(process.env[name]?.trim())]))
  const related = Object.keys(process.env).filter((name) => /SUPABASE|FIREBASE|RAZORPAY|SECRET|SERVICE/i.test(name)).sort()
  return NextResponse.json({ present, relatedNamesSeenAtRuntime: related }, { headers: { 'Cache-Control': 'no-store' } })
}

import { NextResponse } from 'next/server'
import { getSupabaseServiceClient } from '@/lib/razorpay-server'
import { api } from '@/lib/api'
import { log } from '@/lib/logger'

export const runtime = 'nodejs'

export const POST = api('newsletter', { limit: 10, windowSeconds: 600 }, async (request) => {
  if (Number(request.headers.get('content-length') ?? 0) > 1024) return NextResponse.json({ error: 'Request is too large.' }, { status: 413 })
  const body = await request.json().catch(() => null) as { email?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
  try {
    const { error } = await getSupabaseServiceClient().from('newsletter_subscribers')
      .upsert({ email }, { onConflict: 'email', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
    return NextResponse.json({ subscribed: true })
  } catch (cause) {
    log.error('newsletter.failed', cause)
    return NextResponse.json({ error: 'We could not add you just now. Please try again later.' }, { status: 503 })
  }
})

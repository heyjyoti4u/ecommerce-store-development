import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { api } from '@/lib/api'
import { runDueJobs } from '@/lib/jobs'
import { log } from '@/lib/logger'
import { getSupabaseServiceClient } from '@/lib/razorpay-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const digest = (value: string) => createHash('sha256').update(value).digest()

/** Called every few minutes by the Worker's cron trigger (see worker.js). */
export const POST = api('jobs.run', { limit: 30, windowSeconds: 60 }, async (request) => {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: 'The job runner is not configured.' }, { status: 503 })
  if (!timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest(`Bearer ${secret}`))) return NextResponse.json({ error: 'Not allowed.' }, { status: 401 })
  const result = await runDueJobs(20)
  const { error: expiryError } = await getSupabaseServiceClient().rpc('expire_unpaid_orders')
  if (expiryError) log.warn('orders.expiry_failed', expiryError)
  const { error } = await getSupabaseServiceClient().rpc('cleanup_operational_data')
  if (error) log.warn('cleanup.failed', error)
  return NextResponse.json(result)
})

import { NextResponse } from 'next/server'
import { api } from '@/lib/api'
import { log } from '@/lib/logger'
import { requirePermission } from '@/lib/rbac'
import { getSupabaseServiceClient } from '@/lib/razorpay-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { headers: { 'Cache-Control': 'no-store' } }

/** Jobs that are waiting or have given up. */
export const GET = api('admin.jobs', { limit: 60, windowSeconds: 60 }, async (request) => {
  const denied = await requirePermission(request, 'jobs:read')
  if (denied) return denied
  const { data, error } = await getSupabaseServiceClient().from('jobs')
    .select('id,kind,status,attempts,last_error,run_at,created_at').neq('status', 'done').order('created_at', { ascending: false }).limit(100)
  if (error) { log.error('jobs.read_failed', error); return NextResponse.json({ error: 'Jobs are unavailable.' }, { status: 503 }) }
  return NextResponse.json({ jobs: data }, noStore)
})

/** Puts every job that gave up back in the queue. */
export const POST = api('admin.jobs.retry', { limit: 10, windowSeconds: 60 }, async (request) => {
  const denied = await requirePermission(request, 'jobs:retry')
  if (denied) return denied
  const { data, error } = await getSupabaseServiceClient().from('jobs')
    .update({ status: 'pending', attempts: 0, run_at: new Date().toISOString() }).eq('status', 'dead').select('id')
  if (error) { log.error('jobs.retry_failed', error); return NextResponse.json({ error: 'Could not retry jobs.' }, { status: 503 }) }
  log.info('jobs.retried', { count: data?.length ?? 0 })
  return NextResponse.json({ retried: data?.length ?? 0 }, noStore)
})

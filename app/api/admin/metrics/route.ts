import { NextResponse } from 'next/server'
import { api } from '@/lib/api'
import { log } from '@/lib/logger'
import { requirePermission } from '@/lib/rbac'
import { getSupabaseServiceClient } from '@/lib/razorpay-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = api('admin.metrics', { limit: 60, windowSeconds: 60 }, async (request) => {
  const denied = await requirePermission(request, 'metrics:read')
  if (denied) return denied
  const hours = Math.min(168, Math.max(1, Math.floor(Number(new URL(request.url).searchParams.get('hours')) || 24)))
  const { data, error } = await getSupabaseServiceClient().rpc('latency_summary', { p_hours: hours })
  if (error) { log.error('metrics.read_failed', error); return NextResponse.json({ error: 'Metrics are unavailable.' }, { status: 503 }) }
  return NextResponse.json({ hours, routes: data }, { headers: { 'Cache-Control': 'no-store' } })
})

// Latency is stored as per-hour histograms, so p95 costs one small upsert per request.
import { getSupabaseServiceClient } from './razorpay-server.ts'

export async function recordLatency(route: string, durationMs: number, failed: boolean) {
  const { error } = await getSupabaseServiceClient().rpc('record_latency', { p_route: route, p_duration_ms: Math.round(durationMs), p_failed: failed })
  if (error) throw new Error(error.message)
}

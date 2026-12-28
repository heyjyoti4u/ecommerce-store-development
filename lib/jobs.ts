// A small job queue in Postgres. Workers claim jobs with SKIP LOCKED, so any number of
// servers can drain it at once without running the same job twice at the same time.
// A job can still be repeated after a crash, so every handler must be idempotent.
import { getSupabaseServiceClient } from './razorpay-server.ts'
import { processRazorpayEvent, type RazorpayWebhook } from './razorpay-events.ts'
import { log } from './logger.ts'

type Job = { id: number; kind: string; payload: unknown; attempts: number }

const handlers: Record<string, (payload: unknown) => Promise<void>> = {
  razorpay_event: (payload) => processRazorpayEvent(payload as RazorpayWebhook),
}

/**
 * The queue is used only when CRON_SECRET is set, because only then does the scheduled
 * run exist to retry a failed job. Without it, work happens inside the request.
 */
export const queueEnabled = () => Boolean(process.env.CRON_SECRET)

export async function enqueueJob(kind: string, payload: unknown, dedupeKey: string) {
  const { error } = await getSupabaseServiceClient().rpc('enqueue_job', { p_kind: kind, p_payload: payload, p_dedupe_key: dedupeKey })
  if (error) throw new Error(error.message)
}

export async function runDueJobs(limit = 10) {
  const database = getSupabaseServiceClient()
  const { data, error } = await database.rpc('claim_jobs', { p_limit: limit })
  if (error) throw new Error(error.message)
  let failed = 0
  for (const job of (data ?? []) as Job[]) {
    let failure: string | null = null
    try {
      const handler = handlers[job.kind]
      if (!handler) throw new Error(`Unknown job kind: ${job.kind}`)
      await handler(job.payload)
    } catch (cause) {
      failed += 1
      failure = cause instanceof Error ? cause.message.slice(0, 500) : 'Unknown error'
      log.error('job.failed', cause, { jobId: job.id, kind: job.kind, attempts: job.attempts })
    }
    const { error: finishError } = await database.rpc('finish_job', { p_id: job.id, p_error: failure })
    if (finishError) log.error('job.finish_failed', finishError, { jobId: job.id })
  }
  return { ran: (data ?? []).length, failed }
}

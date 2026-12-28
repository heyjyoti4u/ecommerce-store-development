// The OpenNext app plus a cron trigger that retries queued jobs.
import handler from './.open-next/worker.js'

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from './.open-next/worker.js'

const worker = {
  fetch: handler.fetch,
  async scheduled(_controller, env, ctx) {
    if (!env.CRON_SECRET) return
    const request = new Request('https://cron.internal/api/jobs/run', { method: 'POST', headers: { authorization: `Bearer ${env.CRON_SECRET}` } })
    ctx.waitUntil(handler.fetch(request, env, ctx).then((response) => response.text()))
  },
}

export default worker

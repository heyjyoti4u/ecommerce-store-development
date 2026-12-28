// The one wrapper every API route goes through: request id, rate limit, tracing,
// structured access log, latency metric and a last-resort error response.
import { NextResponse } from 'next/server'
import { background } from './background.ts'
import { runWithContext, type RequestContext, type Span } from './context.ts'
import { log } from './logger.ts'
import { recordLatency } from './metrics.ts'
import { checkRateLimit, type Limit } from './rate-limit.ts'
import { exportTrace, parseTraceparent, randomHex } from './tracing.ts'

export function api(route: string, limit: Limit | null, handler: (request: Request) => Promise<Response>) {
  return async function (request: Request): Promise<Response> {
    const incoming = parseTraceparent(request.headers.get('traceparent'))
    const context: RequestContext = {
      requestId: request.headers.get('cf-ray') ?? crypto.randomUUID(),
      traceId: incoming?.traceId ?? randomHex(16), parentSpanId: incoming?.parentSpanId,
      rootSpanId: randomHex(8), route, spans: [],
    }
    return runWithContext(context, async () => {
      const start = Date.now()
      let response: Response
      try {
        const wait = limit ? await checkRateLimit(request, route, limit) : 0
        response = wait
          ? NextResponse.json({ error: 'Too many requests. Please wait a moment and try again.' }, { status: 429, headers: { 'Retry-After': String(wait) } })
          : await handler(request)
      } catch (cause) {
        log.error('request.unhandled', cause)
        response = NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
      }
      const durationMs = Date.now() - start
      const status = response.status
      log.info('request', { method: request.method, status, durationMs })
      response.headers.set('x-request-id', context.requestId)
      const root: Span = {
        id: context.rootSpanId, parentId: context.parentSpanId, name: `${request.method} ${route}`, kind: 2,
        start, end: Date.now(), ok: status < 500,
        attributes: { 'http.request.method': request.method, 'http.route': route, 'http.response.status_code': status },
      }
      await background(() => Promise.allSettled([
        exportTrace(context, root),
        // Rejected floods are not counted: they would distort p95 and add database writes.
        status === 429 ? Promise.resolve() : recordLatency(`${request.method} ${route}`, durationMs, status >= 500),
      ]))
      return response
    })
  }
}

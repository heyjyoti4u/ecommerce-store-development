// OpenTelemetry traces in the standard OTLP/HTTP JSON format, without the Node SDK
// (which does not run on Workers). Spans are exported only when
// OTEL_EXPORTER_OTLP_ENDPOINT is set; Cloudflare's own tracing is on either way.
import { currentContext, type RequestContext, type Span } from './context.ts'

export function randomHex(bytes: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Reads an incoming W3C traceparent header so this request joins the caller's trace. */
export function parseTraceparent(header: string | null) {
  const match = /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/.exec(header ?? '')
  return match && !/^0+$/.test(match[1]) ? { traceId: match[1], parentSpanId: match[2] } : null
}

/** Times one outgoing call as a child span of the current request. */
export async function withSpan<T>(name: string, attributes: Span['attributes'], fn: () => Promise<T>): Promise<T> {
  const context = currentContext()
  if (!context) return fn()
  const span: Span = { id: randomHex(8), parentId: context.rootSpanId, name, kind: 3, start: Date.now(), end: 0, ok: true, attributes }
  try { return await fn() }
  catch (cause) { span.ok = false; throw cause }
  finally { span.end = Date.now(); context.spans.push(span) }
}

const attribute = ([key, value]: [string, string | number]) => ({ key, value: typeof value === 'number' ? { intValue: String(value) } : { stringValue: value } })
const nanos = (ms: number) => `${ms}000000`

export function otlpPayload(context: RequestContext, root: Span) {
  return { resourceSpans: [{
    resource: { attributes: [attribute(['service.name', process.env.OTEL_SERVICE_NAME || 'oro-storefront'])] },
    scopeSpans: [{ scope: { name: 'oro' }, spans: [root, ...context.spans].map((span) => ({
      traceId: context.traceId, spanId: span.id, ...(span.parentId && { parentSpanId: span.parentId }),
      name: span.name, kind: span.kind, startTimeUnixNano: nanos(span.start), endTimeUnixNano: nanos(span.end),
      attributes: Object.entries(span.attributes).map(attribute), status: { code: span.ok ? 1 : 2 },
    })) }],
  }] }
}

export async function exportTrace(context: RequestContext, root: Span) {
  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT
  if (!endpoint) return
  // Standard format: "name=value,name2=value2".
  const headers = Object.fromEntries((process.env.OTEL_EXPORTER_OTLP_HEADERS ?? '').split(',').filter((pair) => pair.includes('='))
    .map((pair) => [pair.slice(0, pair.indexOf('=')).trim(), decodeURIComponent(pair.slice(pair.indexOf('=') + 1).trim())]))
  await fetch(`${endpoint.replace(/\/$/, '')}/v1/traces`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(otlpPayload(context, root)), signal: AbortSignal.timeout(2000),
  })
}

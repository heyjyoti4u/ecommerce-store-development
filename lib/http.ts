// Every call that leaves the server gets a time limit, a circuit breaker and a trace span.
import { createBreaker } from './circuit-breaker.ts'
import { withSpan } from './tracing.ts'

const breakers = new Map<string, ReturnType<typeof createBreaker>>()

export function guardedFetch(service: string, timeoutMs: number) {
  let breaker = breakers.get(service)
  if (!breaker) breakers.set(service, breaker = createBreaker(service))
  return async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const method = init.method ?? (input instanceof Request ? input.method : 'GET')
    // File uploads are allowed longer than ordinary queries.
    const limit = url.pathname.startsWith('/storage/') ? Math.max(timeoutMs, 30_000) : timeoutMs
    const signal = init.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(limit)]) : AbortSignal.timeout(limit)
    return withSpan(`${service} ${method}`, { 'http.request.method': method, 'server.address': url.host, 'url.path': url.pathname }, () =>
      breaker.run(() => fetch(input, { ...init, signal }), (response) => response.status >= 500 || response.status === 429))
  }
}

/** For work that has no AbortSignal of its own. */
export async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} timed out.`)), ms) })])
  } finally { clearTimeout(timer) }
}

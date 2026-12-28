import { AsyncLocalStorage } from 'node:async_hooks'

export type Span = { id: string; parentId?: string; name: string; kind: number; start: number; end: number; ok: boolean; attributes: Record<string, string | number> }
export type RequestContext = { requestId: string; traceId: string; rootSpanId: string; parentSpanId?: string; route: string; spans: Span[] }

const storage = new AsyncLocalStorage<RequestContext>()
export const runWithContext = <T>(context: RequestContext, fn: () => T): T => storage.run(context, fn)
export const currentContext = () => storage.getStore()

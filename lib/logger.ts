// One JSON object per line, so Cloudflare's log search can filter on any field.
// Never pass tokens, keys, addresses, emails or request bodies in here.
import { currentContext } from './context.ts'

type Fields = Record<string, unknown>

function describe(cause: unknown) {
  if (cause instanceof Error) return { error: cause.message, errorName: cause.name, stack: cause.stack?.split('\n').slice(0, 6).join('\n') }
  return cause === undefined ? {} : { error: typeof cause === 'string' ? cause : JSON.stringify(cause) }
}

function write(level: 'info' | 'warn' | 'error', event: string, fields: Fields) {
  const context = currentContext()
  console[level === 'info' ? 'log' : level](JSON.stringify({
    time: new Date().toISOString(), level, event,
    ...(context && { requestId: context.requestId, traceId: context.traceId, route: context.route }),
    ...fields,
  }))
}

export const log = {
  info: (event: string, fields: Fields = {}) => write('info', event, fields),
  warn: (event: string, cause?: unknown, fields: Fields = {}) => write('warn', event, { ...describe(cause), ...fields }),
  error: (event: string, cause?: unknown, fields: Fields = {}) => write('error', event, { ...describe(cause), ...fields }),
}

// Request limits shared by every server: counted in Redis when configured, otherwise
// in Postgres. Nothing is kept in a server's memory. If neither can be reached the
// request is allowed, so a counter outage never takes the shop down.
import { redisCommand } from './redis.ts'
import { getSupabaseServiceClient } from './razorpay-server.ts'
import { log } from './logger.ts'

export type Limit = { limit: number; windowSeconds: number }

async function clientKey(request: Request) {
  // Cloudflare sets this itself; a visitor cannot forge it.
  const address = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(address))
  return Array.from(new Uint8Array(digest).slice(0, 12), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Returns how many seconds to wait, or 0 when the request is within its limit. */
export async function checkRateLimit(request: Request, name: string, { limit, windowSeconds }: Limit): Promise<number> {
  try {
    const key = `rl:${name}:${await clientKey(request)}`
    const count = await redisCommand(['INCR', key])
    if (typeof count === 'number') {
      if (count === 1) await redisCommand(['EXPIRE', key, windowSeconds])
      if (count <= limit) return 0
      const ttl = await redisCommand(['TTL', key])
      if (typeof ttl === 'number' && ttl < 0) await redisCommand(['EXPIRE', key, windowSeconds])
      return typeof ttl === 'number' && ttl > 0 ? ttl : windowSeconds
    }
    const { data, error } = await getSupabaseServiceClient().rpc('hit_rate_limit', { p_key: key, p_limit: limit, p_window_seconds: windowSeconds })
    if (error) throw new Error(error.message)
    return Number(data) || 0
  } catch (cause) {
    log.warn('rate_limit.unavailable', cause)
    return 0
  }
}

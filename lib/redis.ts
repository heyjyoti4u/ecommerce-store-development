// Optional Redis cache over Upstash's HTTP API (Workers-friendly, no client library).
// Server-side only. Without the two variables, or if Redis is slow or down,
// every call simply goes to the database as before.
import { guardedFetch } from './http.ts'
import { log } from './logger.ts'

export async function redisCommand(args: Array<string | number>): Promise<unknown> {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) return null
  try {
    const response = await guardedFetch('redis', 800)(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      cache: 'no-store',
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return ((await response.json()) as { result?: unknown }).result ?? null
  } catch (cause) {
    log.warn('redis.unavailable', cause)
    return null
  }
}

export async function cached<T>(key: string, seconds: number, load: () => Promise<{ value: T; store: boolean }>): Promise<T> {
  const hit = await redisCommand(['GET', key])
  if (typeof hit === 'string') {
    try { return JSON.parse(hit) as T } catch { /* unreadable entry: load again */ }
  }
  const { value, store } = await load()
  if (store) await redisCommand(['SET', key, JSON.stringify(value), 'EX', seconds])
  return value
}

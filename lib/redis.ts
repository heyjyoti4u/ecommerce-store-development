// Optional Redis cache over Upstash's HTTP API (Workers-friendly, no client library).
// Server-side only. Without the two variables, or if Redis is slow or down,
// every call simply goes to the database as before.
async function command(args: Array<string | number>): Promise<unknown> {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) return null
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(800),
      cache: 'no-store',
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return ((await response.json()) as { result?: unknown }).result ?? null
  } catch (cause) {
    console.warn('[redis] Unavailable:', cause instanceof Error ? cause.message : 'Unknown error')
    return null
  }
}

export async function cached<T>(key: string, seconds: number, load: () => Promise<{ value: T; store: boolean }>): Promise<T> {
  const hit = await command(['GET', key])
  if (typeof hit === 'string') {
    try { return JSON.parse(hit) as T } catch { /* unreadable entry: load again */ }
  }
  const { value, store } = await load()
  if (store) await command(['SET', key, JSON.stringify(value), 'EX', seconds])
  return value
}

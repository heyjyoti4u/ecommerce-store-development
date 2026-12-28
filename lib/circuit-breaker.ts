// Stops calling a service that keeps failing, so requests fail fast instead of piling
// up behind it. State is per Worker isolate: it is a speed-up, never a source of truth.
export class CircuitOpenError extends Error {
  constructor(service: string) { super(`${service} is temporarily unavailable.`); this.name = 'CircuitOpenError' }
}

export function createBreaker(service: string, { threshold = 5, cooldownMs = 15_000, now = Date.now } = {}) {
  let failures = 0
  let openedAt = 0
  let probeStartedAt: number | null = null
  return {
    get state(): 'closed' | 'open' | 'half-open' {
      if (failures < threshold) return 'closed'
      return now() - openedAt < cooldownMs ? 'open' : 'half-open'
    },
    async run<T>(fn: () => Promise<T>, isFailure: (result: T) => boolean = () => false): Promise<T> {
      const state = this.state
      // After the cool-down exactly one request is let through to test the service.
      // A probe that never settles (the Worker dropped its request) expires, so it cannot
      // hold the circuit open for good.
      const probing = probeStartedAt !== null && now() - probeStartedAt < cooldownMs
      if (state === 'open' || (state === 'half-open' && probing)) throw new CircuitOpenError(service)
      if (state === 'half-open') probeStartedAt = now()
      const fail = () => { failures += 1; if (failures >= threshold) openedAt = now() }
      try {
        const result = await fn()
        if (isFailure(result)) fail()
        else failures = 0
        return result
      } catch (cause) { fail(); throw cause }
      finally { if (state === 'half-open') probeStartedAt = null }
    },
  }
}

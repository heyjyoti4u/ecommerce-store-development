// Lets Node run the real route handlers: resolves the "@/" alias and swaps out the
// two modules that only exist inside Next.js.
import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'

const root = new URL('../../', import.meta.url)
const empty = 'data:text/javascript,'

registerHooks({
  resolve(specifier, context, next) {
    if (/(^|\/)firebase\/admin(\.ts)?$/.test(specifier) && !specifier.startsWith('firebase')) return { url: new URL('firebase-stub.mjs', import.meta.url).href, shortCircuit: true }
    if (specifier === 'server-only') return { url: empty, shortCircuit: true }
    if (specifier === 'next/server') return next('next/server.js', context)
    if (specifier.startsWith('@/')) {
      const base = new URL(specifier.slice(2), root)
      const url = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((candidate) => existsSync(new URL(candidate)))
      if (url) return { url, shortCircuit: true }
    }
    return next(specifier, context)
  },
})

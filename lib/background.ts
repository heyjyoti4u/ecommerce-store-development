import { after } from 'next/server'
import { log } from './logger.ts'

/** Runs work after the response has been sent, so the customer does not wait for it. */
export async function background(task: () => Promise<unknown>) {
  const safe = () => task().catch((cause) => log.warn('background.failed', cause))
  try { after(safe) }
  catch { await safe() } // outside a request (tests)
}

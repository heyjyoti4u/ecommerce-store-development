export function getAuthCallbackUrl(nextPath: string) {
  const safeNext = nextPath.startsWith('/') && !nextPath.startsWith('//')
    ? nextPath
    : '/account?verified=1'
  const callbackBase = process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL
    || `${window.location.origin}/auth/callback`
  const callbackUrl = new URL(callbackBase, window.location.origin)
  callbackUrl.searchParams.set('next', safeNext)
  return callbackUrl.toString()
}

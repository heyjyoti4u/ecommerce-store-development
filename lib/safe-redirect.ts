/** Returns `value` only when it is a path on this site; otherwise `fallback`. */
export function safeNextPath(value: string | null | undefined, fallback = '/account') {
  // Browsers treat "/\host" like "//host", and strip tabs/newlines, so reject those too.
  if (!value || !value.startsWith('/') || /^\/[/\\]/.test(value) || /[\u0000-\u001f]/.test(value)) return fallback
  return value
}

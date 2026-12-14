/**
 * Where to send the browser after signing in or out, checked so it is always a path on this site.
 *
 * @module
 */

/** Only a path on this site: no scheme, no host, no protocol-relative `//`, no backslash tricks browsers fold into `//`. */
export function safeNext(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || /[\u0000-\u001f]/.test(value)) return '/'
  return value.length > 512 ? '/' : value
}

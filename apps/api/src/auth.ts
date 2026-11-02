import { timingSafeEqual } from 'node:crypto'
import { env } from './env.js'

export const SESSION_COOKIE = 'ecm_session'

/**
 * Compares two strings in constant time so credential checks do not leak length or content through timing.
 */
function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/**
 * Checks the supplied credentials against the single editor account defined by environment variables.
 */
export function verifyEditor(email: string, password: string): boolean {
  const emailOk = safeEqual(email.trim().toLowerCase(), env.EDITOR_EMAIL.toLowerCase())
  const passwordOk = safeEqual(password, env.EDITOR_PASSWORD)
  return emailOk && passwordOk
}

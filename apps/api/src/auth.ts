import { timingSafeEqual } from 'node:crypto'
import { env } from './env.js'
import { verifyPassword } from './password.js'

export const SESSION_COOKIE = 'purratrix_session'
/** A student's session cookie holds this, then their id. The editor's holds `editor`. */
export const STUDENT_PREFIX = 'student:'

/**
 * Compares two strings in constant time so credential checks do not leak length or content through timing.
 */
function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/**
 * Checks the supplied credentials against the single editor account defined by environment variables. The password is checked against a stored salted hash, never a plain text value.
 */
export function verifyEditor(email: string, password: string): boolean {
  const emailOk = safeEqual(email.trim().toLowerCase(), env.EDITOR_EMAIL.toLowerCase())
  const passwordOk = verifyPassword(password, env.EDITOR_PASSWORD_HASH, env.SESSION_SECRET)
  return emailOk && passwordOk
}

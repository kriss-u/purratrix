import { createHmac, pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * Password hashing with PBKDF2-HMAC-SHA512, a per-user random salt and a configurable number of rounds.
 * The password is first run through HMAC with a server-side secret (a pepper), so a leaked hash is
 * useless without SESSION_SECRET.
 *
 * A stored hash is self-describing and contains no `$`, so Docker Compose and shells leave it alone:
 *   pbkdf2-sha512:<rounds>:<salt hex>:<hash hex>
 * Because the rounds and salt travel with the hash, the defaults can be raised later and old hashes keep working.
 */
export const ALGORITHM = 'pbkdf2-sha512'
export const DEFAULT_ROUNDS = 310_000
const KEY_LENGTH = 64

function derive(password: string, pepper: string, salt: Buffer, rounds: number): Buffer {
  const peppered = createHmac('sha512', pepper).update(password).digest()
  return pbkdf2Sync(peppered, salt, rounds, KEY_LENGTH, 'sha512')
}

/**
 * Hashes a password with a fresh random salt. Returns the string to store.
 */
export function hashPassword(password: string, pepper: string, rounds = DEFAULT_ROUNDS): string {
  const salt = randomBytes(16)
  return [ALGORITHM, rounds, salt.toString('hex'), derive(password, pepper, salt, rounds).toString('hex')].join(':')
}

/**
 * Checks a password against a stored hash in constant time. Returns false for malformed hashes.
 */
export function verifyPassword(password: string, stored: string, pepper: string): boolean {
  const [algorithm, roundsText, saltHex, hashHex] = stored.split(':')
  const rounds = Number(roundsText)
  if (algorithm !== ALGORITHM || !Number.isInteger(rounds) || rounds < 1 || !saltHex || !hashHex) return false
  const expected = Buffer.from(hashHex, 'hex')
  const actual = derive(password, pepper, Buffer.from(saltHex, 'hex'), rounds)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/**
 * True when a stored hash uses fewer rounds than the current default, so it can be re-hashed on next sign in.
 */
export function needsRehash(stored: string): boolean {
  return Number(stored.split(':')[1]) < DEFAULT_ROUNDS
}

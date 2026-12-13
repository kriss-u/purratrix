import { eq } from 'drizzle-orm'
import { cleanAnswers, type Answers } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { z } from 'zod'
import { db, appUser } from './db.js'
import { env } from './env.js'
import { hashPassword, needsRehash, verifyPassword } from './password.js'

const Email = z.string().trim().toLowerCase().pipe(z.email().max(254))
// A ceiling as well as a floor: hashing cost grows with nothing, but there is no reason to accept a megabyte "password".
const Name = z.string().trim().min(1, 'Enter your name').max(100)
const Password = z.string().min(8, 'Use at least 8 characters').max(200)

export type Student = { id: string; email: string; name: string; answers: Answers }

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })

// Checked against when an email is unknown, so signing in takes about as long whether or not the account exists.
const DUMMY_HASH = hashPassword('not-a-real-password', env.SESSION_SECRET)

const toStudent = (row: { id: string; email: string; name: string; answers: unknown }): Student => ({ id: row.id, email: row.email, name: row.name, answers: cleanAnswers(row.answers) })

/** Creates a student account. The email is stored lower case and may be registered once. */
export async function signUpStudent(nameInput: string, emailInput: string, passwordInput: string): Promise<Student> {
  const name = Name.safeParse(nameInput)
  if (!name.success) throw bad(name.error.issues[0]?.message ?? 'Enter your name')
  const email = Email.safeParse(emailInput)
  if (!email.success) throw bad('Enter a valid email address')
  const password = Password.safeParse(passwordInput)
  if (!password.success) throw bad(password.error.issues[0]?.message ?? 'Choose a different password')
  const [row] = await db
    .insert(appUser)
    .values({ name: name.data, email: email.data, passwordHash: hashPassword(password.data, env.SESSION_SECRET) })
    .onConflictDoNothing()
    .returning()
  if (!row) throw bad('That email already has an account. Sign in instead.')
  return toStudent(row)
}

/** Returns the student for a correct email and password, or null. Quietly upgrades an old hash to the current number of rounds. */
export async function authenticateStudent(emailInput: string, password: string): Promise<Student | null> {
  const email = Email.safeParse(emailInput)
  const [row] = email.success ? await db.select().from(appUser).where(eq(appUser.email, email.data)).limit(1) : []
  const ok = verifyPassword(password, row?.passwordHash ?? DUMMY_HASH, env.SESSION_SECRET)
  if (!row || !ok) return null
  if (needsRehash(row.passwordHash)) await db.update(appUser).set({ passwordHash: hashPassword(password, env.SESSION_SECRET) }).where(eq(appUser.id, row.id))
  return toStudent(row)
}

/** Loads a student by id for the session cookie, or null if the account is gone. */
export async function findStudent(id: string): Promise<Student | null> {
  if (!z.uuid().safeParse(id).success) return null
  const [row] = await db.select().from(appUser).where(eq(appUser.id, id)).limit(1)
  return row ? toStudent(row) : null
}

/** Merges answers into the student's profile. Unknown facets and values are dropped; an empty string clears a facet. */
export async function saveAnswers(id: string, input: unknown): Promise<Student> {
  const [row] = await db.select().from(appUser).where(eq(appUser.id, id)).limit(1)
  if (!row) throw bad('Account not found')
  const cleared = new Set(Object.entries((input ?? {}) as Record<string, unknown>).filter(([, v]) => v === '').map(([k]) => k))
  const merged = { ...cleanAnswers(row.answers), ...cleanAnswers(input) }
  for (const k of cleared) delete merged[k]
  const [saved] = await db.update(appUser).set({ answers: merged }).where(eq(appUser.id, id)).returning()
  return toStudent(saved!)
}

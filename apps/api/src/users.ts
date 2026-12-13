import { asc, eq } from 'drizzle-orm'
import { cleanAnswers, type Answers } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { z } from 'zod'
import { db, appUser } from './db.ts'
import { env } from './env.ts'
import { cleanRoles, permissionsFor, type Permission, type Role } from './auth/rbac.ts'
import type { SignInResult } from './auth/oidc.ts'

export type User = {
  id: string
  email: string
  name: string
  /** Granted in Purratrix. */
  roles: Role[]
  /** Asserted by the identity provider at the last sign-in. */
  providerRoles: Role[]
  /** Both together: what the person can actually do. */
  effectiveRoles: Role[]
  permissions: Permission[]
  answers: Answers
  disabled: boolean
  lastSignInAt: Date | null
  createdAt: Date
}

type Row = typeof appUser.$inferSelect

const toUser = (row: Row): User => {
  const roles = cleanRoles(row.roles)
  const providerRoles = cleanRoles(row.providerRoles)
  const effectiveRoles = cleanRoles([...roles, ...providerRoles])
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    roles,
    providerRoles,
    effectiveRoles,
    permissions: permissionsFor(effectiveRoles),
    answers: cleanAnswers(row.answers),
    disabled: row.disabled,
    lastSignInAt: row.lastSignInAt,
    createdAt: row.createdAt,
  }
}

const bad = (message: string, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } })

/** Why a sign-in was refused. The web app turns the code into words the person can act on; nothing the provider sent is echoed back. */
export type RefusalCode = 'no_email' | 'invalid_email' | 'unverified_email' | 'disabled' | 'email_in_use'
export class SignInRefused extends Error {
  readonly code: RefusalCode
  constructor(code: RefusalCode) {
    super(code)
    this.code = code
  }
}

/**
 * Finds or creates the account for a completed sign-in and records what the provider said about the person.
 *
 * An account is found by the provider's subject. An account made before single sign-on has no subject yet; it is linked by email, but only when
 * the provider vouches for the address, because otherwise anyone could register someone else's address with the provider and take over the account.
 */
export async function upsertFromSignIn(result: SignInResult): Promise<User> {
  const verified = result.emailVerified || env.OIDC_TRUST_EMAIL
  if (!result.email) throw new SignInRefused('no_email')
  if (!z.email().safeParse(result.email).success) throw new SignInRefused('invalid_email')
  if (!verified) throw new SignInRefused('unverified_email')

  const providerRoles = cleanRoles(result.roles)
  const bootstrap = env.BOOTSTRAP_ADMIN_EMAILS.includes(result.email)
  const now = new Date()

  return db.transaction(async (tx) => {
    let [row] = await tx.select().from(appUser).where(eq(appUser.subject, result.subject)).limit(1).for('update')
    if (!row) {
      const [byEmail] = await tx.select().from(appUser).where(eq(appUser.email, result.email!)).limit(1).for('update')
      if (byEmail?.subject && byEmail.subject !== result.subject) throw new SignInRefused('email_in_use')
      row = byEmail
    }
    if (row?.disabled) throw new SignInRefused('disabled')

    const roles = cleanRoles([...(row?.roles ?? []), ...(bootstrap ? ['admin'] : [])])
    if (row) {
      // The address can change at the provider. Keep the old one if the new one already belongs to a different account.
      const [clash] = row.email === result.email ? [] : await tx.select({ id: appUser.id }).from(appUser).where(eq(appUser.email, result.email!)).limit(1)
      const [saved] = await tx
        .update(appUser)
        .set({
          subject: result.subject,
          email: clash ? row.email : result.email!,
          name: row.name || result.name,
          roles,
          providerRoles,
          lastSignInAt: now,
        })
        .where(eq(appUser.id, row.id))
        .returning()
      return toUser(saved!)
    }
    const [created] = await tx
      .insert(appUser)
      .values({ subject: result.subject, email: result.email!, name: result.name, roles, providerRoles, lastSignInAt: now })
      .returning()
    return toUser(created!)
  })
}

/** Loads an account by id for the session, or null if it is gone or disabled. */
export async function findUser(id: string): Promise<User | null> {
  if (!z.uuid().safeParse(id).success) return null
  const [row] = await db.select().from(appUser).where(eq(appUser.id, id)).limit(1)
  return row && !row.disabled ? toUser(row) : null
}

/** Merges answers into the person's profile. Unknown facets and values are dropped; an empty string clears a facet. */
export async function saveAnswers(id: string, input: unknown): Promise<User> {
  const [row] = await db.select().from(appUser).where(eq(appUser.id, id)).limit(1)
  if (!row) throw bad('Account not found')
  const cleared = new Set(Object.entries((input ?? {}) as Record<string, unknown>).filter(([, v]) => v === '').map(([k]) => k))
  const merged = { ...cleanAnswers(row.answers), ...cleanAnswers(input) }
  for (const k of cleared) delete merged[k]
  const [saved] = await db.update(appUser).set({ answers: merged }).where(eq(appUser.id, id)).returning()
  return toUser(saved!)
}

const Name = z.string().trim().min(1, 'Enter a name').max(100)

/** Changes what the person is called. */
export async function saveName(id: string, input: string): Promise<User> {
  const name = Name.safeParse(input)
  if (!name.success) throw bad(name.error.issues[0]?.message ?? 'Enter a name')
  const [saved] = await db.update(appUser).set({ name: name.data }).where(eq(appUser.id, id)).returning()
  if (!saved) throw bad('Account not found')
  return toUser(saved)
}

/** Every account, oldest first, for the admin's user list. */
export async function listUsers(): Promise<User[]> {
  const rows = await db.select().from(appUser).orderBy(asc(appUser.createdAt))
  return rows.map(toUser)
}

/**
 * Sets the roles granted in Purratrix and whether the account is disabled. An admin cannot take away their own admin role or disable
 * themselves, so an install always keeps someone who can undo a mistake.
 */
export async function updateUserAccess(actorId: string, userId: string, input: { roles?: readonly string[] | null; disabled?: boolean | null }): Promise<User> {
  if (!z.uuid().safeParse(userId).success) throw bad('Account not found')
  const [row] = await db.select().from(appUser).where(eq(appUser.id, userId)).limit(1)
  if (!row) throw bad('Account not found')
  const roles = input.roles ? cleanRoles(input.roles) : cleanRoles(row.roles)
  if (input.roles && input.roles.length !== roles.length) throw bad('Unknown role')
  const self = actorId === userId
  if (self && cleanRoles(row.roles).includes('admin') && !roles.includes('admin') && !cleanRoles(row.providerRoles).includes('admin')) throw bad('You cannot remove your own admin role')
  if (self && input.disabled) throw bad('You cannot disable your own account')
  const [saved] = await db
    .update(appUser)
    .set({ roles, disabled: input.disabled ?? row.disabled })
    .where(eq(appUser.id, userId))
    .returning()
  return toUser(saved!)
}

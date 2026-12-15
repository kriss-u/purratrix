/**
 * Accounts: made or updated at each sign-in from what the provider says, and changed by admins (roles, disabled). What a person can do is worked out
 * from their roles here.
 *
 * @module
 */

import { asc, eq } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { z } from 'zod'
import { isTimeZone } from '@purratrix/graph-core'
import { db, appUser } from './db.ts'
import { env } from './env.ts'
import { cleanRoles, permissionsFor, type Permission, type Role } from './auth/rbac.ts'
import type { SignInResult } from './auth/oidc.ts'

/** A person with an account, with what they can do worked out from their roles. */
export type User = {
  /** Their id. */
  id: string
  /** Their email address, lower case, as the provider last sent it. */
  email: string
  /** What they asked to be called. */
  name: string
  /** Granted in Purratrix. */
  roles: Role[]
  /** Asserted by the identity provider at the last sign-in. */
  providerRoles: Role[]
  /** Both together: what the person can actually do. */
  effectiveRoles: Role[]
  /** What their roles allow. Checks use these, never role names. */
  permissions: Permission[]
  /** Whether the account is disabled: it cannot sign in, and its sessions are ended. */
  disabled: boolean
  /** When they last signed in; null if never. */
  lastSignInAt: Date | null
  /** When the account was made. */
  createdAt: Date
  /** The time zone they chose, or null for the site's. */
  timeZone: string | null
  /** How many days before a deadline their reminders go out. */
  reminderDays: number[]
  /** Whether they have a private calendar feed. */
  hasCalendarFeed: boolean
}

/** What an admin changes about an account; a value left out stays as it is. */
export type UserAccessInput = {
  /** The roles granted in Purratrix. Unknown names are dropped. */
  roles?: readonly string[] | null
  /** Whether the account is disabled. */
  disabled?: boolean | null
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
    disabled: row.disabled,
    lastSignInAt: row.lastSignInAt,
    createdAt: row.createdAt,
    timeZone: row.timeZone,
    reminderDays: row.reminderDays,
    hasCalendarFeed: row.calendarTokenHash !== null,
  }
}

const bad = (message: string, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } })

/** Why a sign-in was refused. The web app turns the code into words the person can act on; nothing the provider sent is echoed back. */
export type RefusalCode = 'no_email' | 'invalid_email' | 'unverified_email' | 'disabled' | 'email_in_use'
/** A refused sign-in, carrying the code the web app shows words for. */
export class SignInRefused extends Error {
  /** Why it was refused. */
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

/** Loads an account by the provider's `<issuer>|<subject>`, for an agent's access token, or null if there is none or it is disabled. */
export async function findUserBySubject(subject: string): Promise<User | null> {
  if (subject.length > 600) return null
  const [row] = await db.select().from(appUser).where(eq(appUser.subject, subject)).limit(1)
  return row && !row.disabled ? toUser(row) : null
}

/** Loads an account by id for the session, or null if it is gone or disabled. */
export async function findUser(id: string): Promise<User | null> {
  if (!z.uuid().safeParse(id).success) return null
  const [row] = await db.select().from(appUser).where(eq(appUser.id, id)).limit(1)
  return row && !row.disabled ? toUser(row) : null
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

/** Sets the person's time zone (an IANA name), or clears it to follow the site's. */
export async function saveTimeZone(id: string, zone: string | null): Promise<User> {
  if (zone !== null && !isTimeZone(zone)) throw bad('Choose a time zone from the list')
  const [saved] = await db.update(appUser).set({ timeZone: zone }).where(eq(appUser.id, id)).returning()
  if (!saved) throw bad('Account not found')
  return toUser(saved)
}

/** The reminder days a person may choose (see reminders/due.ts): from the day itself to a month before. */
const ReminderDays = z.array(z.union([z.literal(0), z.literal(1), z.literal(3), z.literal(7), z.literal(14), z.literal(30)])).min(1).max(6)

/** Sets how many days before a deadline the person's reminders go out. */
export async function saveReminderDays(id: string, days: unknown): Promise<User> {
  const parsed = ReminderDays.safeParse(days)
  if (!parsed.success) throw bad('Choose at least one of: on the day, 1, 3, 7, 14 or 30 days before')
  const [saved] = await db.update(appUser).set({ reminderDays: [...new Set(parsed.data)].sort((a, b) => b - a) }).where(eq(appUser.id, id)).returning()
  if (!saved) throw bad('Account not found')
  return toUser(saved)
}

/** The time zone that decides a person's "today": their own, or the site's. */
export async function zoneOf(userId: string): Promise<string> {
  const [row] = await db.select({ timeZone: appUser.timeZone }).from(appUser).where(eq(appUser.id, userId)).limit(1)
  return row?.timeZone && isTimeZone(row.timeZone) ? row.timeZone : env.SITE_TIME_ZONE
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
export async function updateUserAccess(actorId: string, userId: string, input: UserAccessInput): Promise<User> {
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

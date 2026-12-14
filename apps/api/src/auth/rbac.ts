/**
 * Role-based access control. A user's roles decide their permissions; the API checks permissions, never role names, so a new role is one line here.
 *
 * Everyone who signs in is a member: they can personalize roadmaps and track progress. Roles add to that.
 *
 * @module
 */

/** The roles an account can have, on top of being a member. */
export const ROLES = ['editor', 'admin'] as const
/** One of `ROLES`. */
export type Role = (typeof ROLES)[number]

/** What a role can allow. The API checks these. */
export const PERMISSIONS = [
  /** Create, edit, publish and archive roadmaps, shared libraries, categories, node types and deadlines. */
  'content:write',
  /** See every account and grant or take away roles. */
  'users:manage',
  /** Ask the authoring assistant to read sources and propose drafts. It spends money on the model, so an install can keep it to fewer people. */
  'assistant:run',
] as const
/** One of `PERMISSIONS`. */
export type Permission = (typeof PERMISSIONS)[number]

const GRANTS: Record<Role, readonly Permission[]> = {
  editor: ['content:write', 'assistant:run'],
  admin: ['content:write', 'users:manage', 'assistant:run'],
}

/** Whether a string is a role name Purratrix knows. */
export const isRole = (value: string): value is Role => (ROLES as readonly string[]).includes(value)

/** Keeps the known role names from a list, lower-cased and without repeats, in a stable order. */
export function cleanRoles(values: readonly unknown[]): Role[] {
  const wanted = new Set(values.filter((v): v is string => typeof v === 'string').map((v) => v.trim().toLowerCase()))
  return ROLES.filter((r) => wanted.has(r))
}

/** Every permission the roles carry, in a stable order. */
export function permissionsFor(roles: readonly Role[]): Permission[] {
  const granted = new Set(roles.flatMap((r) => GRANTS[r]))
  return PERMISSIONS.filter((p) => granted.has(p))
}

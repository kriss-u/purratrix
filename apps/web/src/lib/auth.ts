import { redirect } from 'next/navigation'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

/** Only a path on this site: no scheme, no host, no protocol-relative `//`, no backslashes browsers fold into `//`. The API checks again. */
export function safeNext(next: string | undefined | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/'
  return next
}

/** Where to send someone to sign in (or, with `signUp`, to create an account) and come back to `next`. */
export function signInHref(next = '/', options: { signUp?: boolean } = {}): string {
  const params = new URLSearchParams({ next: safeNext(next) })
  if (options.signUp) params.set('signup', '1')
  return `/auth/login?${params}`
}

/** The permissions a web page can require. The API's `rbac.ts` decides which roles have them. */
export type Permission = 'content:write' | 'users:manage' | 'assistant:run'

/** A viewer as far as checking permissions needs. */
export type PermissionHolder = {
  /** The permissions their roles give them. */
  permissions: readonly string[]
}

/**
 * For a server page that needs a permission: sends someone who is not signed in to sign in and back, and someone signed in without the
 * permission to the 403 page. The API enforces the same permission on every field; this only spares people a page that would not load.
 */
export function requirePermission<V extends PermissionHolder>(viewer: V | null | undefined, permission: Permission, path: string): asserts viewer is V {
  if (!viewer) redirect(signInHref(path))
  if (!viewer.permissions.includes(permission)) redirect('/forbidden')
}

const AccessQuery = graphql(`
  query AccessViewer {
    viewer {
      permissions
    }
  }
`)

/**
 * Checks access with a query that asks for nothing protected, before a page loads its data. The page's own query cannot do this: one field
 * the viewer may not read fails the whole query, and a signed-in person without the role would be sent to sign in again, in a loop.
 */
export async function ensurePermission(permission: Permission, path: string): Promise<void> {
  const data = await serverQuery(AccessQuery).catch(() => null)
  requirePermission(data?.viewer, permission, path)
}

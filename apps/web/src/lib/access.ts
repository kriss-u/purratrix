import { audienceLabel, type Attributes, type ConditionClauseT } from '@purratrix/graph-core'

/** Who can open a roadmap: everyone (guests too), anyone signed in, or only people matching a condition. The API enforces it. */
export type AccessMode = 'public' | 'signedIn' | 'cohorts'

/** Who can open a roadmap. */
export type RoadmapAccess = {
  /** Everyone, anyone signed in, or only people matching `condition`. */
  access: AccessMode
  /** Who matches, for `cohorts`; empty otherwise. */
  condition: ConditionClauseT[]
}

/** What the access dialog calls each mode. */
export const ACCESS_NAMES: Record<AccessMode, string> = { public: 'Everyone', signedIn: 'Signed in', cohorts: 'Some people' }

/** The attributes that may decide access: the ones an admin or the sign-in sets, never ones people answer themselves. */
export const trustedAttributes = (attributes: Attributes): Attributes =>
  Object.fromEntries(Object.entries(attributes).filter(([, a]) => a.source === 'admin' || a.source === 'idp'))

/** A short label for who can open a roadmap, such as "Everyone" or "Engineering staff only". */
export function accessLabel(a: RoadmapAccess, attributes: Attributes): string {
  if (a.access !== 'cohorts') return ACCESS_NAMES[a.access]
  return audienceLabel(a.condition, attributes) ?? ACCESS_NAMES.cohorts
}

/** Reads what the API sent, treating anything unexpected as the most closed reading the UI can show. */
export function toAccess(access: string | null | undefined, condition: unknown): RoadmapAccess {
  const mode: AccessMode = access === 'public' || access === 'signedIn' ? access : access === 'cohorts' ? 'cohorts' : 'public'
  return { access: mode, condition: mode === 'cohorts' && Array.isArray(condition) ? (condition as ConditionClauseT[]) : [] }
}

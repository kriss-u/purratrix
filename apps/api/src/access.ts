/**
 * Who can open a published roadmap. Every read of a roadmap goes through `canOpen` (via `openable` and `requireOpen`), which fails closed: an
 * unknown mode, a damaged condition or a value the person gave themselves never lets anyone in.
 *
 * @module
 */

import { eq } from 'drizzle-orm'
import { ConditionClause, clauseMatches, type Answers, type AttributeSource, type Attributes, type ConditionClauseT } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { z } from 'zod'
import { loadAttributes, memberValues } from './attributes.ts'
import type { Context } from './context.ts'
import { db, roadmap } from './db.ts'

/** Who can open a roadmap: everyone (guests too), anyone signed in, or only people whose attributes match its condition. */
export const ACCESS_MODES = ['public', 'signedIn', 'cohorts'] as const
/** One of `ACCESS_MODES`. */
export type AccessMode = (typeof ACCESS_MODES)[number]

/** Who can open a roadmap, as stored on it. */
export type RoadmapAccess = {
  /** One of `ACCESS_MODES`, unchecked as read. */
  access: string
  /** For `cohorts`: the clauses that must all hold, unchecked as read. */
  accessCondition: unknown
}

/** Who can open a roadmap, checked. */
export type CheckedAccess = {
  /** The mode. */
  access: AccessMode
  /** For `cohorts`: the clauses that must all hold. Empty otherwise. */
  accessCondition: ConditionClauseT[]
}

/** What the access check knows about the reader. Null for a guest. */
export type Reader = {
  /** Whether they can edit content (`content:write`), which lets them open every roadmap. */
  staff: boolean
  /** Their attribute values, by key. */
  answers: Answers
  /** Who set each value, by key. Only values set by an admin or at sign-in count for access. */
  sources: Record<string, AttributeSource>
} | null

const Condition = z.array(ConditionClause).max(20)

/** Reads a stored condition, treating anything malformed as a clause nobody meets, so a damaged row never opens a roadmap. */
function storedCondition(raw: unknown): ConditionClauseT[] | null {
  const parsed = Condition.safeParse(raw)
  return parsed.success ? parsed.data : null
}

/** Whether a clause may decide access: it must name an active attribute that people cannot answer themselves. */
const trusted = (facet: string, attributes: Attributes) => {
  const source = attributes[facet]?.source ?? 'self'
  return source === 'admin' || source === 'idp'
}

/**
 * Whether the reader can open a roadmap. Editors and admins always can. For cohorts every clause must hold, on a value an admin or the sign-in set:
 * a missing value, a value the person gave themselves, an attribute that is archived or has become self-answered, or a malformed condition all mean
 * no. Access fails closed, unlike step conditions, where an unanswered question never hides a step.
 */
export function canOpen(r: RoadmapAccess, reader: Reader, attributes: Attributes): boolean {
  if (reader?.staff) return true
  if (r.access === 'public') return true
  if (!reader) return false
  if (r.access === 'signedIn') return true
  if (r.access !== 'cohorts') return false
  const condition = storedCondition(r.accessCondition)
  if (!condition?.length) return false
  return condition.every((c) => {
    if (!trusted(c.facet, attributes)) return false
    const source = reader.sources[c.facet]
    if (source !== 'admin' && source !== 'idp') return false
    return clauseMatches(c, reader.answers) === true
  })
}

/** The reader and the attributes for this request, loaded once however many roadmaps are checked. */
const perRequest = new WeakMap<Context, Promise<{ reader: Reader; attributes: Attributes }>>()

function accessContext(ctx: Context) {
  let found = perRequest.get(ctx)
  if (!found) {
    found = (async () => {
      const attributes = await loadAttributes()
      if (!ctx.viewer) return { reader: null, attributes }
      const values = await memberValues(ctx.viewer.id)
      return { reader: { staff: ctx.viewer.permissions.includes('content:write'), ...values }, attributes }
    })()
    perRequest.set(ctx, found)
  }
  return found
}

/** Keeps the roadmaps the reader can open. */
export async function openable<T extends RoadmapAccess>(ctx: Context, rows: T[]): Promise<T[]> {
  if (rows.every((r) => r.access === 'public')) return rows
  const { reader, attributes } = await accessContext(ctx)
  return rows.filter((r) => canOpen(r, reader, attributes))
}

/**
 * Refuses to act on a roadmap that is not published or that the reader cannot open, with the same answer as a roadmap that does not exist, so its
 * existence is not given away.
 */
export async function requireOpen(ctx: Context, roadmapId: string): Promise<void> {
  const [row] = await db
    .select({ access: roadmap.access, accessCondition: roadmap.accessCondition, publishedVersionId: roadmap.publishedVersionId })
    .from(roadmap)
    .where(eq(roadmap.id, roadmapId))
    .limit(1)
  if (!row?.publishedVersionId || !(await openable(ctx, [row])).length) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
}

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })

/**
 * Checks a condition an editor wants to restrict a roadmap to, against the attributes as they are now: every clause must name an active admin- or
 * sign-in-set attribute and values it has. Self-answered attributes are refused, since anyone could give the answer that lets them in.
 */
export function checkAccessCondition(input: unknown, attributes: Attributes): ConditionClauseT[] {
  const parsed = Condition.safeParse(input)
  if (!parsed.success) throw bad('Check who the roadmap is for')
  const condition = parsed.data
  if (!condition.length) throw bad('Choose at least one group of people, or open the roadmap to everyone signed in')
  if (new Set(condition.map((c) => c.facet)).size !== condition.length) throw bad('Each attribute can appear once')
  for (const c of condition) {
    const spec = attributes[c.facet]
    if (!spec) throw bad('Choose an attribute from the list')
    if (!trusted(c.facet, attributes)) throw bad(`People answer “${spec.name}” themselves, so it cannot decide who may open a roadmap`)
    if (spec.kind === 'number') {
      if ((c.op !== 'lt' && c.op !== 'gte') || c.values.length !== 1 || !Number.isFinite(Number(c.values[0]))) throw bad(`Give one limit for “${spec.name}”`)
    } else if ((c.op !== 'is' && c.op !== 'isNot') || c.values.some((v) => !(v in spec.values))) throw bad(`Choose values of “${spec.name}” from its list`)
  }
  return condition
}

/** Sets who can open a roadmap. The condition is kept only for cohorts. */
export async function setRoadmapAccess(roadmapId: string, access: string, condition: unknown): Promise<CheckedAccess> {
  if (!(ACCESS_MODES as readonly string[]).includes(access)) throw bad('Choose who can open the roadmap')
  const mode = access as AccessMode
  const accessCondition = mode === 'cohorts' ? checkAccessCondition(condition, await loadAttributes()) : []
  const [row] = await db.update(roadmap).set({ access: mode, accessCondition }).where(eq(roadmap.id, roadmapId)).returning({ id: roadmap.id })
  if (!row) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  return { access: mode, accessCondition }
}

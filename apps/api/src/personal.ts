import { and, eq } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { isStepStatus, type StepStatus } from '@purratrix/graph-core'
import { db, roadmapPublished, stepProgress, userRoadmap } from './db.ts'

export type PersonalState = { roadmapId: string; hideInapplicable: boolean }

/** The student's own copy of a roadmap, or null if they have not made one. */
export async function getPersonal(userId: string, roadmapId: string): Promise<PersonalState | null> {
  const [row] = await db.select().from(userRoadmap).where(and(eq(userRoadmap.userId, userId), eq(userRoadmap.roadmapId, roadmapId))).limit(1)
  return row ? { roadmapId, hideInapplicable: row.hideInapplicable } : null
}

/**
 * Makes the student's copy of a roadmap if there is none, and sets the hide choice when one is given. Safe to call again and again, so every action that
 * should start tracking can just call it.
 */
export async function ensurePersonal(userId: string, roadmapId: string, hideInapplicable?: boolean): Promise<PersonalState> {
  const [row] = await db
    .insert(userRoadmap)
    .values({ userId, roadmapId, hideInapplicable: hideInapplicable ?? false })
    .onConflictDoUpdate({ target: [userRoadmap.userId, userRoadmap.roadmapId], set: hideInapplicable === undefined ? { userId } : { hideInapplicable } })
    .returning()
  return { roadmapId, hideInapplicable: row!.hideInapplicable }
}

/** What the student has marked on a roadmap, by step id. */
export async function getProgress(userId: string, roadmapId: string): Promise<Record<string, StepStatus>> {
  const rows = await db.select().from(stepProgress).where(and(eq(stepProgress.userId, userId), eq(stepProgress.roadmapId, roadmapId)))
  return Object.fromEntries(rows.filter((r) => isStepStatus(r.status)).map((r) => [r.nodeId, r.status as StepStatus]))
}

/**
 * Marks a step (or clears the mark with null), and makes the student's copy of the roadmap if they did not have one: marking a step is starting to track.
 * The step has to be on the roadmap as it is published, so a mark can never point at something that was never there.
 */
export async function setStepStatus(userId: string, roadmapId: string, nodeId: string, status: string | null | undefined): Promise<PersonalState> {
  if (status != null && !isStepStatus(status)) throw new GraphQLError('Choose in progress, done or skipped', { extensions: { code: 'BAD_USER_INPUT' } })
  const [published] = await db.select({ graph: roadmapPublished.graph }).from(roadmapPublished).where(eq(roadmapPublished.roadmapId, roadmapId)).limit(1)
  if (!published) throw new GraphQLError('Roadmap not found', { extensions: { code: 'BAD_USER_INPUT' } })
  const known = ((published.graph as { nodes?: { id: string }[] }).nodes ?? []).some((n) => n.id === nodeId)
  if (!known) throw new GraphQLError('That step is not on this roadmap', { extensions: { code: 'BAD_USER_INPUT' } })
  const personal = await ensurePersonal(userId, roadmapId)
  if (status == null) await db.delete(stepProgress).where(and(eq(stepProgress.userId, userId), eq(stepProgress.roadmapId, roadmapId), eq(stepProgress.nodeId, nodeId)))
  else
    await db
      .insert(stepProgress)
      .values({ userId, roadmapId, nodeId, status })
      .onConflictDoUpdate({ target: [stepProgress.userId, stepProgress.roadmapId, stepProgress.nodeId], set: { status, updatedAt: new Date() } })
  return personal
}

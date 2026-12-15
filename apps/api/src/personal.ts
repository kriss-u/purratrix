/**
 * A reader's own copy of a roadmap: their settings, start date and progress on each step.
 *
 * @module
 */

import { and, eq, sql } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { z } from 'zod'
import { isStepStatus, localDate, type StepStatus } from '@purratrix/graph-core'
import { db, roadmapPublished, stepProgress, userRoadmap } from './db.ts'
import { zoneOf } from './users.ts'

/** A reader's own settings for one roadmap. */
export type PersonalState = {
  /** The roadmap. */
  roadmapId: string
  /** Whether steps that don't apply to them are hidden, not just dimmed. */
  hideInapplicable: boolean
  /** When they started, as an ISO date, for deadlines counted from the start. */
  startedOn: string | null
  /** Whether they asked for deadline reminders by email for it. */
  remind: boolean
}

/** The student's own copy of a roadmap, or null if they have not made one. */
export async function getPersonal(userId: string, roadmapId: string): Promise<PersonalState | null> {
  const [row] = await db.select().from(userRoadmap).where(and(eq(userRoadmap.userId, userId), eq(userRoadmap.roadmapId, roadmapId))).limit(1)
  return row ? { roadmapId, hideInapplicable: row.hideInapplicable, startedOn: row.startedOn, remind: row.remind } : null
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
  return { roadmapId, hideInapplicable: row!.hideInapplicable, startedOn: row!.startedOn, remind: row!.remind }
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
  const today = localDate(new Date(), await zoneOf(userId))
  if (status == null) await db.delete(stepProgress).where(and(eq(stepProgress.userId, userId), eq(stepProgress.roadmapId, roadmapId), eq(stepProgress.nodeId, nodeId)))
  else
    await db
      .insert(stepProgress)
      .values({ userId, roadmapId, nodeId, status, doneOn: status === 'done' ? today : null })
      .onConflictDoUpdate({
        target: [stepProgress.userId, stepProgress.roadmapId, stepProgress.nodeId],
        // Marking a done step done again keeps the day it was first done; any other mark clears it.
        set: { status, updatedAt: new Date(), doneOn: status === 'done' ? sql`coalesce(case when ${stepProgress.status} = 'done' then ${stepProgress.doneOn} end, ${today}::date)` : null },
      })
  return personal
}

/** The day each step was marked done, by step id, for deadlines counted from finishing a step. */
export async function getDoneDates(userId: string, roadmapId: string): Promise<Record<string, string>> {
  const rows = await db.select({ nodeId: stepProgress.nodeId, doneOn: stepProgress.doneOn }).from(stepProgress).where(and(eq(stepProgress.userId, userId), eq(stepProgress.roadmapId, roadmapId), eq(stepProgress.status, 'done')))
  return Object.fromEntries(rows.filter((r) => r.doneOn).map((r) => [r.nodeId, r.doneOn!]))
}

/** A start date as a reader may give it: a real ISO date, not before 1950 nor more than a year ahead. Null clears it. */
export const StartedOn = z.iso
  .date()
  .refine((d) => d >= '1950-01-01' && d <= new Date(Date.now() + 366 * 86_400_000).toISOString().slice(0, 10), 'Choose a date between 1950 and a year from now')
  .nullable()

/** Sets when the reader started on a roadmap (or clears it), making their copy of the roadmap if they had none. */
export async function setStartedOn(userId: string, roadmapId: string, startedOn: string | null): Promise<PersonalState> {
  const parsed = StartedOn.safeParse(startedOn)
  if (!parsed.success) throw new GraphQLError('Choose a date between 1950 and a year from now', { extensions: { code: 'BAD_USER_INPUT' } })
  await ensurePersonal(userId, roadmapId)
  await db.update(userRoadmap).set({ startedOn: parsed.data }).where(and(eq(userRoadmap.userId, userId), eq(userRoadmap.roadmapId, roadmapId)))
  return (await getPersonal(userId, roadmapId))!
}

/** Turns deadline reminders by email on or off for one roadmap, making the reader's copy of it if they had none. */
export async function setReminders(userId: string, roadmapId: string, on: boolean): Promise<PersonalState> {
  await ensurePersonal(userId, roadmapId)
  await db.update(userRoadmap).set({ remind: on }).where(and(eq(userRoadmap.userId, userId), eq(userRoadmap.roadmapId, roadmapId)))
  return (await getPersonal(userId, roadmapId))!
}

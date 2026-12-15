/**
 * Loads what a person's deadlines depend on, for every published roadmap of theirs they can still open: the reminder job reads the ones they want
 * reminders for, the calendar feed all of them. Both then work out the dates with `personDeadlines`, so emails, the feed and the page agree.
 *
 * @module
 */

import { and, eq, inArray } from 'drizzle-orm'
import type { Attributes, CompiledGraph } from '@purratrix/graph-core'
import { canOpen } from '../access.ts'
import { memberValues } from '../attributes.ts'
import { db, roadmap, roadmapPublished, stepProgress, userRoadmap } from '../db.ts'
import type { User } from '../users.ts'
import type { PersonInput } from './due.ts'

/** One of a person's roadmaps, with what their deadlines on it depend on. */
export type PersonRoadmap = {
  /** The roadmap's database id. */
  id: string
  /** Its title. */
  title: string
  /** The last part of its web address. */
  slug: string
  /** The published graph and the person's dates, answers and marks on it. */
  input: PersonInput
}

/** The person's published roadmaps they can open, by title; with `remindOnly`, just the ones they asked for reminders on. */
export async function personRoadmaps(user: User, attributes: Attributes, remindOnly: boolean): Promise<PersonRoadmap[]> {
  const rows = await db
    .select({ id: roadmap.id, title: roadmap.title, slug: roadmap.slug, access: roadmap.access, accessCondition: roadmap.accessCondition, graph: roadmapPublished.graph, startedOn: userRoadmap.startedOn })
    .from(userRoadmap)
    .innerJoin(roadmap, eq(roadmap.id, userRoadmap.roadmapId))
    .innerJoin(roadmapPublished, eq(roadmapPublished.roadmapId, roadmap.id))
    .where(remindOnly ? and(eq(userRoadmap.userId, user.id), eq(userRoadmap.remind, true)) : eq(userRoadmap.userId, user.id))
    .orderBy(roadmap.title)
  if (!rows.length) return []
  const values = await memberValues(user.id)
  const reader = { staff: user.permissions.includes('content:write'), ...values }
  const open = rows.filter((r) => canOpen(r, reader, attributes))
  if (!open.length) return []
  const marks = await db.select().from(stepProgress).where(and(eq(stepProgress.userId, user.id), inArray(stepProgress.roadmapId, open.map((r) => r.id))))
  return open.map((r) => {
    const mine = marks.filter((m) => m.roadmapId === r.id)
    return {
      id: r.id,
      title: r.title,
      slug: r.slug,
      input: {
        graph: r.graph as CompiledGraph,
        dates: { startedOn: r.startedOn, doneOn: new Map(mine.filter((m) => m.doneOn).map((m) => [m.nodeId, m.doneOn!])) },
        answers: values.answers,
        marks: new Map(mine.map((m) => [m.nodeId, m.status])),
      },
    }
  })
}

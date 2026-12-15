/**
 * The reminder job. It runs every hour, and sends each person who asked for reminders at most one email a day, once their own day has reached
 * REMINDER_HOUR. Nothing is recorded as sent until the mail server took the email, so a failed send is tried again the next hour.
 *
 * @module
 */

import { and, eq, gte, inArray, lt } from 'drizzle-orm'
import { localDate, localHour, type CompiledGraph } from '@purratrix/graph-core'
import { canOpen } from '../access.ts'
import { loadAttributes, memberValues } from '../attributes.ts'
import { appUser, db, reminderDigest, reminderSent, roadmap, roadmapPublished, stepProgress, userRoadmap } from '../db.ts'
import { env } from '../env.ts'
import { findUser } from '../users.ts'
import { digestMail, type DigestRoadmap } from './email.ts'
import { dueReminders, sentKey, type DueItem } from './due.ts'
import { dropLinks, newLink, pruneLinks } from './links.ts'
import type { SendMail } from './mail.ts'

/** What one run did. */
export type ReminderRun = {
  /** People sent an email. */
  sent: number
  /** People whose email the mail server refused; they are tried again next hour. */
  failed: number
}

/** Sent rows and daily claims are kept this long after their day, then removed. */
const KEEP_DAYS = 60

/**
 * Sends today's reminders to everyone due one. `now` is a parameter so tests can run the job at any hour in any zone, and `send` so they can catch
 * the emails instead of sending them.
 */
export async function runReminders(send: SendMail, now = new Date()): Promise<ReminderRun> {
  const run: ReminderRun = { sent: 0, failed: 0 }
  const people = await db
    .selectDistinct({ id: appUser.id })
    .from(userRoadmap)
    .innerJoin(appUser, eq(appUser.id, userRoadmap.userId))
    .where(and(eq(userRoadmap.remind, true), eq(appUser.disabled, false)))
  if (people.length) {
    const attributes = await loadAttributes()
    for (const { id } of people) {
      try {
        const outcome = await remindPerson(id, attributes, send, now)
        if (outcome === 'sent') run.sent++
        if (outcome === 'failed') run.failed++
      } catch (e) {
        run.failed++
        console.error('reminders: could not work out one person’s reminders', (e as Error).message)
      }
    }
  }
  const cutoff = localDate(new Date(now.getTime() - KEEP_DAYS * 86_400_000), 'UTC')
  await Promise.all([pruneLinks(now), db.delete(reminderDigest).where(lt(reminderDigest.localDate, cutoff)), db.delete(reminderSent).where(lt(reminderSent.dueDate, cutoff))])
  return run
}

async function remindPerson(userId: string, attributes: Awaited<ReturnType<typeof loadAttributes>>, send: SendMail, now: Date): Promise<'sent' | 'failed' | 'nothing'> {
  const user = await findUser(userId)
  if (!user?.email) return 'nothing'
  const zone = user.timeZone ?? env.SITE_TIME_ZONE
  if (localHour(now, zone) < env.REMINDER_HOUR) return 'nothing'
  const today = localDate(now, zone)
  const [claimed] = await db.select().from(reminderDigest).where(and(eq(reminderDigest.userId, userId), eq(reminderDigest.localDate, today))).limit(1)
  if (claimed) return 'nothing'

  const rows = await db
    .select({ id: roadmap.id, title: roadmap.title, slug: roadmap.slug, access: roadmap.access, accessCondition: roadmap.accessCondition, graph: roadmapPublished.graph, startedOn: userRoadmap.startedOn })
    .from(userRoadmap)
    .innerJoin(roadmap, eq(roadmap.id, userRoadmap.roadmapId))
    .innerJoin(roadmapPublished, eq(roadmapPublished.roadmapId, roadmap.id))
    .where(and(eq(userRoadmap.userId, userId), eq(userRoadmap.remind, true)))
    .orderBy(roadmap.title)
  const values = await memberValues(userId)
  const reader = { staff: user.permissions.includes('content:write'), ...values }
  const open = rows.filter((r) => canOpen(r, reader, attributes))
  if (!open.length) return 'nothing'
  const ids = open.map((r) => r.id)
  const [marks, sent] = await Promise.all([
    db.select().from(stepProgress).where(and(eq(stepProgress.userId, userId), inArray(stepProgress.roadmapId, ids))),
    db.select().from(reminderSent).where(and(eq(reminderSent.userId, userId), inArray(reminderSent.roadmapId, ids), gte(reminderSent.dueDate, today))),
  ])

  const due: { r: (typeof open)[number]; items: DueItem[] }[] = []
  for (const r of open) {
    const mine = marks.filter((m) => m.roadmapId === r.id)
    const items = dueReminders({
      graph: r.graph as CompiledGraph,
      dates: { startedOn: r.startedOn, doneOn: new Map(mine.filter((m) => m.doneOn).map((m) => [m.nodeId, m.doneOn!])) },
      answers: values.answers,
      marks: new Map(mine.map((m) => [m.nodeId, m.status])),
      today,
      leadDays: user.reminderDays,
      sent: new Set(sent.filter((s) => s.roadmapId === r.id).map((s) => sentKey(s.nodeId, s.dueDate, s.leadDays))),
    })
    if (items.length) due.push({ r, items })
  }
  if (!due.length) return 'nothing'

  // The claim: a second worker, or the next hour, finds it and sends nothing more today.
  const [claim] = await db.insert(reminderDigest).values({ userId, localDate: today }).onConflictDoNothing().returning()
  if (!claim) return 'nothing'
  const tokens: string[] = []
  const link = async (roadmapId: string | null) => {
    const t = await newLink(userId, roadmapId)
    tokens.push(t)
    return t
  }
  try {
    const roadmaps: DigestRoadmap[] = []
    for (const { r, items } of due) roadmaps.push({ title: r.title, url: `${env.PUBLIC_URL}/roadmaps/${encodeURIComponent(r.slug)}`, unsubscribeUrl: `${env.PUBLIC_URL}/reminders/unsubscribe?t=${await link(r.id)}`, items })
    const all = await link(null)
    await send(
      digestMail({
        to: user.email,
        name: user.name,
        roadmaps,
        unsubscribeAllUrl: `${env.PUBLIC_URL}/reminders/unsubscribe?t=${all}`,
        oneClickUrl: `${env.PUBLIC_URL}/reminders/one-click?t=${all}`,
        settingsUrl: `${env.PUBLIC_URL}/profile`,
      }),
    )
  } catch (e) {
    // Not sent: give the day back, and drop links no email carries.
    await db.delete(reminderDigest).where(and(eq(reminderDigest.userId, userId), eq(reminderDigest.localDate, today)))
    await dropLinks(tokens)
    const err = e as Error & { code?: string }
    console.error('reminders: the mail server did not take an email', err.code ?? '', err.message)
    return 'failed'
  }
  await db
    .insert(reminderSent)
    .values(due.flatMap(({ r, items }) => items.map((i) => ({ userId, roadmapId: r.id, nodeId: i.nodeId, dueDate: i.date, leadDays: i.leadDays }))))
    .onConflictDoNothing()
  return 'sent'
}

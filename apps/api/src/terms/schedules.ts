/**
 * Schedules: when each kind of deadline falls in each period. A category passes its schedule down to everything under it unless something sets its
 * own.
 *
 * @module
 */

import { DeadlineRule, type ScheduleRules } from '@purratrix/graph-core'
import { asc, eq, sql } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { category, db, deadlineRule, deadlineType, period, roadmap, schedule } from '../db.ts'
import { cleanDescription } from '../description.ts'

/** A schedule as the admin's list shows it, with its rules and how much names it. */
export type ScheduleListing = typeof schedule.$inferSelect & {
  /** When each kind of deadline falls in each period. */
  rules: ScheduleRules
  /** How many categories name it themselves. */
  categories: number
  /** How many roadmaps name it themselves. */
  roadmaps: number
}

/** A schedule as an editor saves it. */
export type ScheduleInput = {
  /** The schedule to rename; empty to create one. */
  id?: string | null
  /** Its name. */
  name: string
  /** What it is for; left out keeps the saved one. */
  description?: string | null
}

/** The schedule a category passes down, and which category set it. */
export type PassedSchedule = {
  /** The schedule's id. */
  id: string
  /** Its name. */
  name: string
  /** The name of the category that set it: the category itself, or the nearest one above. */
  from: string
}

/** The schedule a roadmap or category follows, and where it comes from. */
export type EffectiveSchedule = {
  /** The schedule's id. */
  id: string
  /** Its name. */
  name: string
  /** Whether it comes from a category above, not from the thing itself. */
  inherited: boolean
  /** The category that set it, when inherited. */
  from: string | null
}

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })
const conflict = (message: string) => new GraphQLError(message, { extensions: { code: 'CONFLICT' } })
/** The database, or a transaction on it: the parts these functions use, so a caller can pass either. */
export type Executor = Pick<typeof db, 'select' | 'execute'>

/** A schedule's rules, by kind of deadline and then period. */
export async function scheduleRules(scheduleId: string | null, tx: Executor = db): Promise<ScheduleRules> {
  if (!scheduleId) return {}
  const rows = await tx.select().from(deadlineRule).where(eq(deadlineRule.scheduleId, scheduleId))
  const rules: ScheduleRules = {}
  for (const r of rows) (rules[r.deadlineTypeKey] ??= {})[r.periodKey] = { month: r.month, day: r.day, yearOffset: r.yearOffset }
  return rules
}

/** Every schedule with its rules and how many categories and roadmaps name it directly. */
export async function listSchedules(): Promise<ScheduleListing[]> {
  const rows = await db.select().from(schedule).orderBy(asc(schedule.name))
  const cats = await db.select({ id: category.scheduleId, n: sql<number>`count(*)::int` }).from(category).groupBy(category.scheduleId)
  const maps = await db.select({ id: roadmap.scheduleId, n: sql<number>`count(*)::int` }).from(roadmap).groupBy(roadmap.scheduleId)
  const catN = new Map(cats.map((c) => [c.id, c.n]))
  const mapN = new Map(maps.map((c) => [c.id, c.n]))
  return Promise.all(rows.map(async (s) => ({ ...s, rules: await scheduleRules(s.id), categories: catN.get(s.id) ?? 0, roadmaps: mapN.get(s.id) ?? 0 })))
}

const one = async (id: string) => {
  const found = (await listSchedules()).find((s) => s.id === id)
  if (!found) throw new GraphQLError('Schedule not found', { extensions: { code: 'NOT_FOUND' } })
  return found
}

/** Turns the unique-name index's refusal into the message the check would give. */
async function named<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (e) {
    const cause = (e as { cause?: { constraint?: string } }).cause ?? (e as { constraint?: string })
    if (cause.constraint === 'schedule_name_key') throw conflict('There is already a schedule with that name')
    throw e
  }
}

const cleanName = (name: string) => {
  const n = name.trim().replace(/\s+/g, ' ')
  if (!n || n.length > 80) throw bad('Give the schedule a name of up to 80 characters')
  return n
}

/** Creates a schedule, or renames one. A description left out keeps the saved one. */
export async function saveSchedule(input: ScheduleInput) {
  const name = cleanName(input.name)
  const description = cleanDescription(input.description)
  const id = await named(async () => {
    if (input.id) {
      const [row] = await db
        .update(schedule)
        .set({ name, ...(description === undefined ? {} : { description }) })
        .where(eq(schedule.id, input.id))
        .returning({ id: schedule.id })
      if (!row) throw new GraphQLError('Schedule not found', { extensions: { code: 'NOT_FOUND' } })
      return row.id
    }
    const [row] = await db.insert(schedule).values({ name, description: description ?? null }).returning({ id: schedule.id })
    return row!.id
  })
  return one(id)
}

/** Copies a schedule and all its rules under a new name, so a variant can start from it. */
export async function copySchedule(id: string, name: string) {
  const clean = cleanName(name)
  const newId = await named(() =>
    db.transaction(async (tx) => {
      const [source] = await tx.select({ description: schedule.description }).from(schedule).where(eq(schedule.id, id)).limit(1)
      if (!source) throw new GraphQLError('Schedule not found', { extensions: { code: 'NOT_FOUND' } })
      const [created] = await tx.insert(schedule).values({ name: clean, description: source.description }).returning({ id: schedule.id })
      const rules = await tx.select().from(deadlineRule).where(eq(deadlineRule.scheduleId, id))
      if (rules.length) await tx.insert(deadlineRule).values(rules.map((r) => ({ ...r, scheduleId: created!.id })))
      return created!.id
    }),
  )
  return one(newId)
}

/**
 * Sets when a kind of deadline falls in a period under a schedule, or removes the rule (null), so the period has no such deadline. Roadmaps keep the
 * dates they have; the rule applies to terms set from now on and to resetting a date.
 */
export async function setScheduleRule(scheduleId: string, typeKey: string, periodKey: string, rule: unknown) {
  await one(scheduleId)
  const [type] = await db.select().from(deadlineType).where(eq(deadlineType.key, typeKey)).limit(1)
  const [p] = await db.select().from(period).where(eq(period.key, periodKey)).limit(1)
  if (!type || type.state !== 'active') throw bad('Choose a kind of deadline from the list')
  if (!p || p.state !== 'active') throw bad('Choose a period from the list')
  const where = sql`${deadlineRule.scheduleId} = ${scheduleId} and ${deadlineRule.deadlineTypeKey} = ${typeKey} and ${deadlineRule.periodKey} = ${periodKey}`
  if (rule === null || rule === undefined) {
    await db.delete(deadlineRule).where(where)
  } else {
    const parsed = DeadlineRule.safeParse(rule)
    if (!parsed.success) throw bad('A rule needs a month, a day and a year')
    const values = { month: parsed.data.month, day: parsed.data.day, yearOffset: parsed.data.yearOffset }
    await db
      .insert(deadlineRule)
      .values({ scheduleId, deadlineTypeKey: typeKey, periodKey, ...values })
      .onConflictDoUpdate({ target: [deadlineRule.scheduleId, deadlineRule.deadlineTypeKey, deadlineRule.periodKey], set: values })
  }
  return one(scheduleId)
}

/** Deletes a schedule. Refused while a category or roadmap names it, since their dates come from it. */
export async function deleteSchedule(id: string) {
  const s = await one(id)
  const users = s.categories + s.roadmaps
  if (users > 0) {
    const parts = [s.categories && `${s.categories} categor${s.categories === 1 ? 'y' : 'ies'}`, s.roadmaps && `${s.roadmaps} roadmap${s.roadmaps === 1 ? '' : 's'}`].filter(Boolean)
    throw conflict(`${parts.join(' and ')} use${users === 1 ? 's' : ''} this schedule. Choose another for ${users === 1 ? 'it' : 'them'} first.`)
  }
  await db.delete(schedule).where(eq(schedule.id, id))
  return true
}

/** The schedule a category passes down: its own, or the nearest one above it. */
export async function categorySchedule(categoryId: string, tx: Executor = db): Promise<PassedSchedule | null> {
  const result = await tx.execute<{ id: string; name: string; from: string }>(sql`
    WITH RECURSIVE up AS (
      SELECT id, parent_id, schedule_id, name, 0 AS d FROM category WHERE id = ${categoryId}
      UNION ALL
      SELECT c.id, c.parent_id, c.schedule_id, c.name, up.d + 1 FROM category c JOIN up ON c.id = up.parent_id
    )
    SELECT s.id, s.name, up.name AS "from" FROM up JOIN schedule s ON s.id = up.schedule_id ORDER BY up.d LIMIT 1
  `)
  return result.rows[0] ?? null
}

/**
 * The schedule a roadmap's default dates come from: its own if it sets one, otherwise its category's. `inherited` says which, and `from` names the
 * category that set it.
 */
export async function roadmapSchedule(r: Pick<typeof roadmap.$inferSelect, 'scheduleId' | 'categoryId'>, tx: Executor = db): Promise<EffectiveSchedule | null> {
  if (r.scheduleId) {
    const [own] = await tx.select({ id: schedule.id, name: schedule.name }).from(schedule).where(eq(schedule.id, r.scheduleId)).limit(1)
    if (own) return { ...own, inherited: false, from: null as string | null }
  }
  const up = await categorySchedule(r.categoryId, tx)
  return up ? { id: up.id, name: up.name, inherited: true, from: up.from as string | null } : null
}

/** Sets the schedule a category passes down, or clears it (null) so it passes down its parent's. */
export async function setCategorySchedule(categoryId: string, scheduleId: string | null) {
  if (scheduleId) await one(scheduleId)
  const [row] = await db.update(category).set({ scheduleId }).where(eq(category.id, categoryId)).returning({ id: category.id })
  if (!row) throw new GraphQLError('Category not found', { extensions: { code: 'NOT_FOUND' } })
}

/**
 * Names the kinds of deadline that the document's steps follow the term for but that the schedule gives no date in the period, so a roadmap with that
 * term and schedule would have no date for them.
 */
export async function deadlinesMissing(doc: unknown, rules: ScheduleRules, periodKey: string): Promise<string[]> {
  const used = new Set<string>()
  for (const n of (doc as { nodes?: { content?: { deadline?: { type?: string; date?: string } } }[] })?.nodes ?? []) {
    const d = n.content?.deadline
    if (d?.type && !d.date) used.add(d.type)
  }
  const missing = [...used].filter((k) => !rules[k]?.[periodKey])
  if (!missing.length) return []
  const names = new Map((await db.select().from(deadlineType)).map((t) => [t.key, t.name]))
  return missing.map((k) => names.get(k) ?? k)
}

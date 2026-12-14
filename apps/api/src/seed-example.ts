/**
 * The university example: fall, spring and summer periods, the usual kinds of admissions deadline, a schedule per degree level (with dates for
 * Bachelor's (freshman)) and a university's words for the home page. Run it to try Purratrix out (`pnpm --filter @purratrix/api db:seed:example`);
 * a real install sets up its own under Admin, Schedules and Labels. It only adds what is missing, so it never overwrites an edit. Check the dates
 * against a real calendar before relying on them.
 */
import { eq, sql } from 'drizzle-orm'
import { db, deadlineRule, deadlineType, period, schedule, siteLabel } from './db.ts'

const PERIODS = [
  { key: 'fall', name: 'Fall' },
  { key: 'spring', name: 'Spring' },
  { key: 'summer', name: 'Summer' },
]

const DEADLINE_TYPES = [
  { key: 'priority', name: 'Priority deadline' },
  { key: 'regular', name: 'Regular deadline' },
  { key: 'fafsa_priority', name: 'FAFSA priority deadline' },
  { key: 'enrollment_deposit', name: 'Enrollment deposit deadline' },
  { key: 'housing_priority', name: 'Housing priority deadline' },
]

type Rule = { month: number; day: number; yearOffset: number }

/**
 * A schedule per degree level. A rule's year offset counts from the term's year, so the Fall 2027 priority deadline (Dec 1, offset -1) is Dec 1, 2026.
 * Only Bachelor's (freshman) has dates; the others start empty rather than with guesses.
 */
const SCHEDULES: { name: string; rules: Record<string, Record<string, Rule>> }[] = [
  {
    name: "Bachelor's (freshman)",
    rules: {
      priority: { fall: { month: 12, day: 1, yearOffset: -1 }, spring: { month: 10, day: 1, yearOffset: -1 }, summer: { month: 2, day: 1, yearOffset: 0 } },
      regular: { fall: { month: 2, day: 1, yearOffset: 0 }, spring: { month: 11, day: 1, yearOffset: -1 }, summer: { month: 4, day: 15, yearOffset: 0 } },
      fafsa_priority: { fall: { month: 12, day: 15, yearOffset: -1 } },
      enrollment_deposit: { fall: { month: 5, day: 1, yearOffset: 0 } },
      housing_priority: { fall: { month: 5, day: 1, yearOffset: 0 } },
    },
  },
  { name: "Bachelor's (transfer)", rules: {} },
  { name: "Bachelor's (re-entry)", rules: {} },
  { name: "Master's", rules: {} },
  { name: 'PhD', rules: {} },
]

for (const [position, p] of PERIODS.entries()) await db.insert(period).values({ ...p, position }).onConflictDoNothing()
for (const [position, t] of DEADLINE_TYPES.entries()) await db.insert(deadlineType).values({ ...t, position }).onConflictDoNothing()
for (const s of SCHEDULES) {
  let [row] = await db.select().from(schedule).where(eq(sql`lower(${schedule.name})`, s.name.toLowerCase())).limit(1)
  row ??= (await db.insert(schedule).values({ name: s.name }).returning())[0]!
  for (const [type, byPeriod] of Object.entries(s.rules)) {
    for (const [periodKey, rule] of Object.entries(byPeriod)) {
      await db.insert(deadlineRule).values({ scheduleId: row.id, deadlineTypeKey: type, periodKey, ...rule }).onConflictDoNothing()
    }
  }
}
// The words a university's readers expect, unless an admin has already chosen others.
for (const [key, value] of Object.entries({ browse: 'Browse programs', filterTop: 'College', filterRows: 'Degree' })) {
  await db.insert(siteLabel).values({ key, value }).onConflictDoNothing()
}
await db.$client.end()

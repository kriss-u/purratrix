/**
 * Which deadlines a person should be reminded of today. Pure, so the rules can be tested without a database or a clock: the job gathers the inputs
 * and sends what this returns. It uses the same pieces as the reader's own page, so a reminder never names a deadline the page doesn't show them.
 *
 * @module
 */

import { daysUntil, stepsDone, stepsNotForMe, withPersonalDeadlines, type Answers, type CompiledGraph, type PersonalDates } from '@purratrix/graph-core'

/** The reminder days a person may choose: how many days before a deadline. 0 is the day itself. */
export const REMINDER_DAYS = [0, 1, 3, 7, 14, 30] as const

/** One deadline to remind someone of. */
export type DueItem = {
  /** The step's id in the roadmap's document. */
  nodeId: string
  /** The step's title, as editors wrote it: untrusted text. */
  title: string
  /** The deadline, as an ISO date. */
  date: string
  /** Days from the person's today to the deadline: 0 is today. */
  daysLeft: number
  /** The reminder day this is for, recorded so it isn't sent again. */
  leadDays: number
}

/** What `dueReminders` needs to know about a person and one roadmap. */
export type DueInput = {
  /** The roadmap as published. */
  graph: CompiledGraph
  /** When they started, and when they finished each step, for deadlines that depend on the person. */
  dates: PersonalDates
  /** Their attribute values, for steps that apply only to some people. */
  answers: Answers
  /** Their marks by step id: `done`, `skipped` or `in_progress`. */
  marks: ReadonlyMap<string, string>
  /** Today in their time zone, as an ISO date. */
  today: string
  /** Their reminder days. */
  leadDays: readonly number[]
  /** Reminders already sent, as `nodeId|date|leadDays` (see `sentKey`). */
  sent: ReadonlySet<string>
}

/** How a sent reminder is looked up: one deadline, on one date, at one lead. */
export const sentKey = (nodeId: string, date: string, leadDays: number): string => `${nodeId}|${date}|${leadDays}`

/**
 * The deadlines to remind the person of today, soonest first. A deadline is due when it is today or later and has come within one of their reminder
 * days. Only the nearest such day counts, so a job that missed a few days sends one line for a deadline, not one for every day it missed; a deadline
 * that was already reminded at that day is left out. Steps that aren't for the person, steps they finished (and what hangs off them) and steps they
 * skipped are left out, as are deadlines that are rules they haven't given the dates for.
 */
export function dueReminders(input: DueInput): DueItem[] {
  const leads = [...new Set(input.leadDays)].filter((d) => Number.isInteger(d) && d >= 0).sort((a, b) => a - b)
  if (!leads.length) return []
  const graph = withPersonalDeadlines(input.graph, input.dates)
  const notForMe = stepsNotForMe(graph, input.answers)
  const done = stepsDone(graph, input.marks)
  const out: DueItem[] = []
  for (const n of graph.nodes) {
    if (!n.deadline?.date || notForMe.has(n.id) || done.has(n.id) || input.marks.get(n.id) === 'skipped') continue
    const daysLeft = daysUntil(input.today, n.deadline.date)
    if (daysLeft < 0) continue
    const lead = leads.find((d) => d >= daysLeft)
    if (lead === undefined || input.sent.has(sentKey(n.id, n.deadline.date, lead))) continue
    out.push({ nodeId: n.id, title: n.title, date: n.deadline.date, daysLeft, leadDays: lead })
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft || a.title.localeCompare(b.title))
}

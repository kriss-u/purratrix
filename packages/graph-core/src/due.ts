import { z } from 'zod'
import type { CompiledGraph } from './compile.ts'
import { shortDate, type ResolvedDeadline } from './terms.ts'

/**
 * A deadline that depends on the person, not on the calendar: "within two years of starting", "six months after the general exam". A deadline kind
 * (terms.ts) falls on the same date for everyone in a term; this one falls on a different date for each person, counted from when they started or from
 * when they finished another step. The roadmap stores only the rule. A reader who says when they started, and marks steps done, sees real dates.
 */
export const DUE_UNITS = ['days', 'weeks', 'months', 'years'] as const
/** A unit a relative deadline is counted in. */
export type DueUnit = (typeof DUE_UNITS)[number]

/** The Zod schema of a relative deadline as a document stores it in a step's `content.due`. */
export const RelativeDue = z
  .object({
    /** How many units: 1 to 120. */
    amount: z.number().int().min(1).max(120),
    /** What the amount counts: days, weeks, months or years. */
    unit: z.enum(DUE_UNITS),
    /** Counted from when the person started (`start`) or from when they finished `step`, a step of the same roadmap. */
    after: z.enum(['start', 'step']),
    /** The id of the step it counts from, when `after` is `step`. */
    step: z.string().max(64).optional(),
  })
  .refine((d) => (d.after === 'step') === !!d.step, { message: 'A due date after a step names the step; one after the start names none', path: ['step'] })
/** A relative deadline: so long after the person started, or after they finished another step. */
export type RelativeDueT = z.infer<typeof RelativeDue>

const SHORT: Record<DueUnit, [string, string]> = { days: ['day', 'days'], weeks: ['wk', 'wks'], months: ['mo', 'mo'], years: ['yr', 'yrs'] }
const LONG: Record<DueUnit, [string, string]> = { days: ['day', 'days'], weeks: ['week', 'weeks'], months: ['month', 'months'], years: ['year', 'years'] }
const span = (d: RelativeDueT, names: Record<DueUnit, [string, string]>) => `${d.amount} ${names[d.unit][d.amount === 1 ? 0 : 1]}`
/** Step titles are cut to this many characters on the map, where the label has to fit in a step's footer. */
const TITLE_ON_MAP = 18
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/** The short form drawn on a step after "Due", such as "within 2 yrs of start" or "6 mo after General exam". */
export function dueLabel(d: RelativeDueT, stepTitle?: string): string {
  return d.after === 'start' ? `within ${span(d, SHORT)} of start` : `${span(d, SHORT)} after ${cut(stepTitle ?? 'a step', TITLE_ON_MAP)}`
}

/** The whole rule in words, for a step's details and for the assistant: "Within 2 years of starting". */
export function dueSentence(d: RelativeDueT, stepTitle?: string): string {
  return d.after === 'start' ? `Within ${span(d, LONG)} of starting` : `Within ${span(d, LONG)} of finishing “${stepTitle ?? 'another step'}”`
}

/** A date plus an amount of time. Months and years keep the day of the month, or the month's last day when it has fewer (Jan 31 + 1 month = Feb 28). */
export function addToDate(iso: string, amount: number, unit: DueUnit): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  if (unit === 'days' || unit === 'weeks') {
    const t = new Date(Date.UTC(y, m - 1, d + amount * (unit === 'weeks' ? 7 : 1)))
    return t.toISOString().slice(0, 10)
  }
  const months = (m - 1) + amount * (unit === 'years' ? 12 : 1)
  const year = y + Math.floor(months / 12)
  const month = (months % 12) + 1
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}

/** What a reader has told us that relative deadlines count from: when they started, and when they finished each step (by step id). */
export type PersonalDates = {
  /** When they started on the roadmap, as an ISO date. */
  startedOn?: string | null
  /** The day they finished each step, by step id, as ISO dates. */
  doneOn?: ReadonlyMap<string, string>
}

/**
 * Each relative deadline that can be worked out for this reader, as a dated deadline like any other. One that counts from a step they haven't finished
 * (or from a start they haven't given) stays a rule, drawn as words.
 */
export function personalDeadlines(graph: CompiledGraph, dates: PersonalDates): Map<string, ResolvedDeadline> {
  const out = new Map<string, ResolvedDeadline>()
  for (const n of graph.nodes) {
    if (!n.due || n.deadline) continue
    const from = n.due.after === 'start' ? dates.startedOn : n.due.step ? dates.doneOn?.get(n.due.step) : undefined
    if (!from || !/^\d{4}-\d{2}-\d{2}$/.test(from)) continue
    const date = addToDate(from, n.due.amount, n.due.unit)
    out.set(n.id, { date, type: 'relative', label: `${shortDate(date)}, ${date.slice(0, 4)}`, fromTerm: false })
  }
  return out
}

/** The graph with this reader's relative deadlines turned into dates, so the map, Key dates and the step drawer show them like any deadline. */
export function withPersonalDeadlines(graph: CompiledGraph, dates: PersonalDates): CompiledGraph {
  const resolved = personalDeadlines(graph, dates)
  if (!resolved.size) return graph
  return { ...graph, nodes: graph.nodes.map((n) => (resolved.has(n.id) ? { ...n, deadline: resolved.get(n.id) } : n)) }
}

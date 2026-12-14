import { z } from 'zod'
import type { NodeContentT } from './schema.ts'

/** A key for a period or a kind of deadline: lower case letters, digits and underscores, starting with a letter. Keys never change once made. */
const Key = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/)

/**
 * The term a roadmap is for: one of the periods an admin defined (Fall, Q1, Cohort A...) and a year, such as Fall 2027. Documents never hold a term;
 * it is stored on the roadmap, so the period is named by its key.
 */
export const Term = z.object({
  /** The period's key, such as `fall`. */
  period: Key,
  /** The year, such as 2027. */
  year: z.number().int().min(2000).max(2200),
})
/** A term, such as Fall 2027 (see `Term`). */
export type TermT = z.infer<typeof Term>

/**
 * When a kind of deadline falls, as a month and day plus how many years from the term's year. The Fall 2027 priority deadline is in December 2026,
 * so its offset is -1, and the Fall 2027 regular deadline is in February 2027, so its offset is 0.
 */
export const DeadlineRule = z.object({
  /** The month, 1 to 12. */
  month: z.number().int().min(1).max(12),
  /** The day of the month, 1 to 31. A day past the month's end falls on its last day. */
  day: z.number().int().min(1).max(31),
  /** Years from the term's year: -2 to 1. */
  yearOffset: z.number().int().min(-2).max(1),
})
/** When a kind of deadline falls in a period (see `DeadlineRule`). */
export type DeadlineRuleT = z.infer<typeof DeadlineRule>

/** A period a term can be in, such as Fall or Q1, in the order admins listed them. */
export const PeriodSpec = z.object({
  /** The period's key, which terms store. Never changes once made. */
  key: z.string(),
  /** Its name: "Fall". */
  name: z.string(),
  /** Where it comes in the admin's list; lower comes first. */
  position: z.number().optional(),
  /** Archived periods can't be picked for new terms, but terms that use one keep working. */
  archived: z.boolean().optional(),
})
/** A period (see `PeriodSpec`). */
export type PeriodSpecT = z.infer<typeof PeriodSpec>

/** One kind of deadline (priority, regular...). When it falls is up to each schedule; steps refer to it by key. */
export const DeadlineTypeSpec = z.object({
  /** The kind's key, which steps store in `content.deadline.type`. Never changes once made. */
  key: z.string(),
  /** Its name: "Priority deadline". */
  name: z.string(),
  /** Where it comes in the admin's list; lower comes first. */
  position: z.number().optional(),
  /** Archived kinds can't be picked for new steps, but steps that use one keep their dates. */
  archived: z.boolean().optional(),
})
/** A kind of deadline (see `DeadlineTypeSpec`). */
export type DeadlineTypeSpecT = z.infer<typeof DeadlineTypeSpec>

/** A schedule's rules: for each kind of deadline, the rule in each period. A period without a rule has no such deadline. */
export type ScheduleRules = Record<string, Record<string, DeadlineRuleT>>

/** A deadline as a resolved date, ready to draw. `fromTerm` is false when the step overrides the term's date. */
export type ResolvedDeadline = {
  /** The date, as an ISO date. */
  date: string
  /** The kind of deadline's key, `custom` for a date of the step's own, or `relative` for one worked out from a reader's dates. */
  type: string
  /** The date as drawn on the step: "Sep 30", or with the year when it isn't this year's. */
  label: string
  /** Whether the date comes from the roadmap's term rather than the step itself. */
  fromTerm: boolean
}

/**
 * Names a term the way people say it, such as Fall 2027, with the period's name when the periods are given (its key otherwise).
 */
export function termLabel(term: TermT, periods?: Record<string, Pick<PeriodSpecT, 'name'>>): string {
  return `${periods?.[term.period]?.name ?? term.period} ${term.year}`
}

/**
 * Formats an ISO date such as 2026-12-01 as a short label such as Dec 1.
 */
export function shortDate(iso: string): string {
  const [, month, day] = iso.split('-').map(Number)
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${names[(month ?? 1) - 1]} ${day}`
}

/**
 * Works out the date a rule gives for a term. A day past the end of the month (Feb 30) lands on the month's last day.
 */
export function ruleDate(rule: DeadlineRuleT, term: TermT): string {
  const year = term.year + rule.yearOffset
  const lastDay = new Date(Date.UTC(year, rule.month, 0)).getUTCDate()
  const day = Math.min(rule.day, lastDay)
  return `${String(year).padStart(4, '0')}-${String(rule.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * The dates a schedule gives for a term, by kind of deadline. Kinds with no rule for the term's period are left out.
 */
export function defaultTermDates(term: TermT, rules: ScheduleRules): Record<string, string> {
  const dates: Record<string, string> = {}
  for (const [type, byPeriod] of Object.entries(rules)) {
    const rule = byPeriod[term.period]
    if (rule) dates[type] = ruleDate(rule, term)
  }
  return dates
}

/**
 * Settles the date of a step's deadline: the step's own date if it sets one, otherwise the term's date for that kind of deadline.
 * Returns undefined when the step has no deadline, or when it follows the term and the term has no date for that kind.
 */
export function resolveDeadline(deadline: NodeContentT['deadline'], termDates: Record<string, string> | undefined): ResolvedDeadline | undefined {
  if (!deadline) return undefined
  const own = deadline.date
  const date = own ?? termDates?.[deadline.type]
  if (!date) return undefined
  return { date, type: deadline.type, label: shortDate(date), fromTerm: !own }
}

import { z } from 'zod'

export const SEASONS = ['fall', 'spring', 'summer'] as const
export const Season = z.enum(SEASONS)
export type SeasonT = z.infer<typeof Season>

/** The term a roadmap is for, such as Fall 2027. */
export const Term = z.object({ season: Season, year: z.number().int().min(2000).max(2200) })
export type TermT = z.infer<typeof Term>

/**
 * When a kind of deadline falls, as a month and day plus how many years from the term's year. The Fall 2027 priority deadline is in December 2026,
 * so its offset is -1, and the Fall 2027 regular deadline is in February 2027, so its offset is 0.
 */
export const DeadlineRule = z.object({
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
  yearOffset: z.number().int().min(-2).max(1),
})
export type DeadlineRuleT = z.infer<typeof DeadlineRule>

/** A degree level such as Bachelor's (freshman), Master's or PhD. Deadlines differ between them, so a roadmap has one. */
export const DegreeLevelSpec = z.object({ key: z.string(), name: z.string(), abbreviation: z.string().optional() })
export type DegreeLevelSpecT = z.infer<typeof DegreeLevelSpec>

/** The rule for each season. A season without a rule has no such deadline. */
export const SeasonRules = z.partialRecord(Season, DeadlineRule)
export type SeasonRulesT = z.infer<typeof SeasonRules>

/** One kind of deadline (priority, regular, ...) and its rules, by degree level and then by season. A level without rules does not have this deadline. */
export const DeadlineTypeSpec = z.object({
  key: z.string(),
  name: z.string(),
  rules: z.record(z.string(), SeasonRules),
})
export type DeadlineTypeSpecT = z.infer<typeof DeadlineTypeSpec>

/** A deadline as a resolved date, ready to draw. `fromTerm` is false when the step overrides the term's date. */
export type ResolvedDeadline = { date: string; type: string; label: string; fromTerm: boolean }

const SEASON_NAMES: Record<SeasonT, string> = { fall: 'Fall', spring: 'Spring', summer: 'Summer' }

/**
 * Names a term the way people say it, such as Fall 2027.
 */
export function termLabel(term: TermT): string {
  return `${SEASON_NAMES[term.season]} ${term.year}`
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
 * The rule a kind of deadline has for a degree level and season, if any.
 */
export function ruleFor(type: DeadlineTypeSpecT, level: string | null | undefined, season: SeasonT): DeadlineRuleT | undefined {
  return level ? type.rules[level]?.[season] : undefined
}

/**
 * The dates the defaults give for a term and degree level, by deadline type. Types with no rule for the level and season are left out.
 */
export function defaultTermDates(term: TermT, level: string | null | undefined, types: DeadlineTypeSpecT[]): Record<string, string> {
  const dates: Record<string, string> = {}
  for (const t of types) {
    const rule = ruleFor(t, level, term.season)
    if (rule) dates[t.key] = ruleDate(rule, term)
  }
  return dates
}

/**
 * Settles the date of a step's deadline: the step's own date if it sets one, otherwise the term's date for that kind of deadline.
 * Returns undefined when the step has no deadline, or when it follows the term and the term has no date for that kind.
 */
export function resolveDeadline(deadline: { type: string; date?: string } | undefined, termDates: Record<string, string> | undefined): ResolvedDeadline | undefined {
  if (!deadline) return undefined
  const own = deadline.date
  const date = own ?? termDates?.[deadline.type]
  if (!date) return undefined
  return { date, type: deadline.type, label: shortDate(date), fromTerm: !own }
}

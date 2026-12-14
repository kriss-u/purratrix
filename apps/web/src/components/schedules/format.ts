import type { DeadlineRuleT } from '@purratrix/graph-core'

/** The month names, January first, for the date pickers. */
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** The years a recurring date can fall in, counted from the term's year, with how the picker says each. */
export const YEAR_OFFSETS: [number, string][] = [
  [-2, '2 years before the term'],
  [-1, 'the year before the term'],
  [0, 'the same year as the term'],
  [1, 'the year after the term'],
]

/** Formats an ISO date as, for example, Dec 1, 2026. */
export function niceDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y!, m! - 1, d!).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Describes a rule in words, for example "Dec 1, the year before the term". */
export function describeRule(rule: DeadlineRuleT): string {
  return `${MONTHS[rule.month - 1]!.slice(0, 3)} ${rule.day}, ${YEAR_OFFSETS.find(([o]) => o === rule.yearOffset)?.[1] ?? ''}`
}

/** Turns a name into a key: "Priority deadline" becomes priority_deadline. */
export function keyFrom(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^[^a-z]+/, '').slice(0, 32)
}

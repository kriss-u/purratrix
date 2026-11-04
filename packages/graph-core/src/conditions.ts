import { z } from 'zod'

/**
 * Who a step is for. A step has a list of clauses that must all hold (AND). A clause names a facet (a question about the applicant, such as where they
 * live), says whether the step is for the listed values or for everyone but them, and lists the values (any one of them matches, OR).
 *
 *   residency is [international]            "International students only"
 *   residency is [domestic, international]  "Domestic or international students"
 *   residency isNot [international]         "Not for international students"
 *
 * No clauses means the step is for everyone. Anything a facet cannot say ("if you have AP credit") goes in the step's free-text note instead.
 */
export const ConditionClause = z.object({
  facet: z.string().max(40),
  op: z.enum(['is', 'isNot']),
  values: z.array(z.string().max(40)).min(1),
})
export type ConditionClauseT = z.infer<typeof ConditionClause>

export type FacetSpec = {
  name: string
  /** What the applicants are called in a sentence: "International students". */
  noun: string
  /** The values in the order the editor lists them, with the word each one stands for. */
  values: Record<string, string>
}

/**
 * The questions a step can depend on, the same for every roadmap. New ones are added here (later they can move to the registry); the editor, the
 * generated text and any later personalization all read this one list.
 */
export const FACETS: Record<string, FacetSpec> = {
  residency: { name: 'Residency', noun: 'students', values: { domestic: 'Domestic', international: 'International' } },
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** The words for one clause, for example "International students only". A facet or value that is no longer defined is written as it was stored. */
export function clauseLabel(c: ConditionClauseT): string {
  const spec = FACETS[c.facet]
  const words = c.values.map((v) => spec?.values[v] ?? v)
  const who = words.map((w, i) => (i === 0 ? w : lower(w))).join(' or ')
  const noun = spec?.noun ?? c.facet
  return c.op === 'is' ? (c.values.length === 1 ? `${who} ${noun} only` : `${who} ${noun}`) : `Not for ${words.map(lower).join(' or ')} ${noun}`
}

/** Who the step is for as one line, or undefined when it is for everyone. */
export function audienceLabel(condition: ConditionClauseT[] | undefined): string | undefined {
  return condition?.length ? condition.map(clauseLabel).join('; ') : undefined
}

/** The text of the condition pill drawn on a step: who it is for, then the author's own note. Undefined when the step has neither. */
export function conditionPill(c: { condition?: ConditionClauseT[]; conditionText?: string }): string | undefined {
  return [audienceLabel(c.condition), c.conditionText?.trim()].filter(Boolean).join(' · ') || undefined
}

/** Sets, changes or removes a facet's clause in a condition. `values` empty or `op` undefined removes it. */
export function withClause(condition: ConditionClauseT[], facet: string, op: 'is' | 'isNot' | undefined, values: string[]): ConditionClauseT[] {
  const rest = condition.filter((c) => c.facet !== facet)
  return op && values.length ? [...rest, { facet, op, values }] : rest
}

const LEGACY_AUDIENCE = /^(domestic|international)(?:\s+(?:students?|applicants?))?\.?$/i

/**
 * The older way of saying who a step is for: a "some applicants" flag, a free-text `appliesTo` and a typed condition. This reads it into the new fields.
 * "Domestic students" and "International students" become a residency clause (and their text is dropped); other text is kept as the note, and a long
 * `appliesTo` that cannot be a note goes in front of the details so it is not lost. Input that already has a `condition` is left alone.
 */
export function upgradeLegacyCondition(input: Record<string, unknown>): Record<string, unknown> {
  const { requirement, appliesTo, ...rest } = input
  if (rest.condition !== undefined || (requirement === undefined && appliesTo === undefined)) return rest
  const out: Record<string, unknown> = { ...rest }
  const note = typeof rest.conditionText === 'string' ? rest.conditionText.trim() : ''
  const who = typeof appliesTo === 'string' ? appliesTo.trim() : ''
  const exact = LEGACY_AUDIENCE.exec(note) ?? LEGACY_AUDIENCE.exec(who)
  const leading = /^(domestic|international)\b/i.exec(who)
  const audience = (exact ?? leading)?.[1]?.toLowerCase()
  if (audience) out.condition = [{ facet: 'residency', op: 'is', values: [audience] }]
  if (LEGACY_AUDIENCE.test(note)) delete out.conditionText
  if (who && !LEGACY_AUDIENCE.test(who) && who !== note) {
    const details = typeof rest.details === 'string' ? rest.details : ''
    if (!details.includes(who)) out.details = `**Who this is for:** ${who}${details ? `\n\n${details}` : ''}`.slice(0, 2000)
  }
  return out
}

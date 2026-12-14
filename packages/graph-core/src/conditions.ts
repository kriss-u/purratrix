import { z } from 'zod'

/**
 * Who a step is for. A step has a list of clauses that must all hold (AND). A clause names a facet (a question about the applicant, such as where they
 * live), says whether the step is for the listed values or for everyone but them, and lists the values (any one of them matches, OR).
 *
 *   residency is [international]            "International students only"
 *   residency is [domestic, international]  "Domestic or international students"
 *   residency isNot [international]         "Not for international students"
 *
 * A facet that is a number (a GPA) uses `lt` (below the limit) or `gte` (at or above it) and holds the limit as its one value:
 *
 *   gpa lt [3.5]                            "GPA under 3.5"
 *
 * No clauses means the step is for everyone. Anything a facet cannot say ("if you have AP credit") goes in the step's free-text note instead.
 */
export const ConditionClause = z.object({
  /** The key of the attribute the clause asks about, such as `residency`. Keys never change, so this stays valid as attributes are renamed. */
  facet: z.string().max(40),
  /** How the person's value is compared: `is` one of the values, `isNot` any of them, below (`lt`) or at least (`gte`) a number. */
  op: z.enum(['is', 'isNot', 'lt', 'gte']),
  /** The option keys to compare with, or for `lt` and `gte` the one limit, as a string. */
  values: z.array(z.string().max(40)).min(1),
})
/** One clause of who a step is for, as stored in a document (see `ConditionClause`). */
export type ConditionClauseT = z.infer<typeof ConditionClause>

/** How a clause compares a person's value: `is`, `isNot`, `lt` (below) or `gte` (at least). */
export type ClauseOp = ConditionClauseT['op']

/** Where a person's value for an attribute comes from: they answer it, an admin sets it, or the identity provider asserts it at sign-in. */
export type AttributeSource = 'self' | 'admin' | 'idp'

/**
 * An attribute: a question about a person that steps can depend on, such as residency or seniority. Editors define them; the options of a choice
 * attribute are its cohorts. Keys never change once made, because step conditions in documents refer to them.
 */
export type FacetSpec = {
  /** Who gives the value. Only `self` attributes can be answered by the person; the others are shown to them read-only. Defaults to `self`. */
  source?: AttributeSource
  /** Whether the answer is one of the listed `values` (the default) or a number between `min` and `max`. */
  kind?: 'choice' | 'number'
  /** For a number: the lowest answer allowed. */
  min?: number
  /** For a number: the highest answer allowed. */
  max?: number
  /** For a number: the hint shown in the empty field, such as "3.2". */
  placeholder?: string
  /** How a student says each answer about themselves, for the button that gives it: "I am an international student". */
  statements?: Record<string, string>
  /** The attribute's name, as editors see it in lists: "Residency". */
  name: string
  /** The question a student is asked to answer this facet, as a sentence. */
  question: string
  /** What the applicants are called in a sentence: "International students". */
  noun: string
  /** The values in the order the editor lists them, with the word each one stands for. */
  values: Record<string, string>
}

/** An attribute as the API describes it: the same as `FacetSpec`, under the name the admin pages use. */
export type AttributeSpec = FacetSpec

/** The attributes a deployment has defined, by key, in the order editors listed them. They come from the API; nothing here is built in. */
export type Attributes = Record<string, FacetSpec>

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** The words for one clause, for example "International students only". A facet or value that is no longer defined is written as it was stored. */
export function clauseLabel(c: ConditionClauseT, attributes: Attributes): string {
  const spec = attributes[c.facet]
  if (c.op === 'lt' || c.op === 'gte') return `${spec?.noun ?? c.facet} ${c.op === 'lt' ? 'under' : ''} ${c.values[0] ?? ''}${c.op === 'gte' ? ' or higher' : ''}`.replace(/\s+/g, ' ').trim()
  const words = c.values.map((v) => spec?.values[v] ?? v)
  const who = words.map((w, i) => (i === 0 ? w : lower(w))).join(' or ')
  const noun = spec?.noun ?? c.facet
  return c.op === 'is' ? (c.values.length === 1 ? `${who} ${noun} only` : `${who} ${noun}`) : `Not for ${words.map(lower).join(' or ')} ${noun}`
}

/** Who the step is for as one line, or undefined when it is for everyone. */
export function audienceLabel(condition: ConditionClauseT[] | undefined, attributes: Attributes): string | undefined {
  return condition?.length ? condition.map((c) => clauseLabel(c, attributes)).join('; ') : undefined
}

/** The text of the condition pill drawn on a step: who it is for, then the author's own note. Undefined when the step has neither. */
export function conditionPill(
  c: {
    /** Who the step is for. */
    condition?: ConditionClauseT[]
    /** The author's own note about when it applies. */
    conditionText?: string
  },
  attributes: Attributes,
): string | undefined {
  return [audienceLabel(c.condition, attributes), c.conditionText?.trim()].filter(Boolean).join(' · ') || undefined
}

/** What a student has told us about themselves: the value they chose for each facet, by facet key. A facet they have not answered is simply absent. */
export type Answers = Record<string, string>

/**
 * Whether one clause holds for the answers, or undefined when it cannot be told yet because the facet has not been answered.
 */
export function clauseMatches(c: ConditionClauseT, answers: Answers): boolean | undefined {
  const answer = answers[c.facet]
  if (answer === undefined) return undefined
  if (c.op === 'lt' || c.op === 'gte') {
    const value = Number(answer)
    const limit = Number(c.values[0])
    if (!Number.isFinite(value) || !Number.isFinite(limit)) return undefined
    return c.op === 'lt' ? value < limit : value >= limit
  }
  return c.op === 'is' ? c.values.includes(answer) : !c.values.includes(answer)
}

/**
 * Whether a step is for someone with these answers. Every clause must hold. A facet the person has not answered never rules a step out, so a new
 * visitor sees everything until they say who they are.
 */
export function matchesCondition(condition: ConditionClauseT[] | undefined, answers: Answers): boolean {
  return (condition ?? []).every((c) => clauseMatches(c, answers) !== false)
}

/** The attributes that some step in the list depends on, in the order they are defined. These are the questions worth asking about this roadmap. */
export function facetsUsed(conditions: (ConditionClauseT[] | undefined)[], attributes: Attributes): string[] {
  const used = new Set(conditions.flatMap((c) => (c ?? []).map((x) => x.facet)))
  return Object.keys(attributes).filter((k) => used.has(k))
}

/** Keeps only answers that name a defined facet and a value it allows (one of its choices, or a number in its range), so stored answers can be trusted. */
export function cleanAnswers(input: unknown, attributes: Attributes): Answers {
  const out: Answers = {}
  if (!input || typeof input !== 'object') return out
  for (const [facet, value] of Object.entries(input as Record<string, unknown>)) {
    const spec = attributes[facet]
    if (!spec || typeof value !== 'string') continue
    if (spec.kind === 'number') {
      const n = Number(value)
      if (value.trim() !== '' && Number.isFinite(n) && n >= (spec.min ?? -Infinity) && n <= (spec.max ?? Infinity)) out[facet] = String(n)
    } else if (value in spec.values) out[facet] = value
  }
  return out
}

/** Sets, changes or removes a facet's clause in a condition. `values` empty or `op` undefined removes it. */
export function withClause(condition: ConditionClauseT[], facet: string, op: ClauseOp | undefined, values: string[]): ConditionClauseT[] {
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

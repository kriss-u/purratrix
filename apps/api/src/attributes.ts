/**
 * Attributes and their options: what admins define about people, and each person's values. Steps and access conditions refer to them by key.
 *
 * @module
 */

import { and, asc, eq, inArray } from 'drizzle-orm'
import { cleanAnswers, type Answers, type AttributeSource, type Attributes } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { z } from 'zod'
import { attribute, attributeOption, db, memberAttribute, type Assert, type Same } from './db.ts'

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })

/** An attribute as the `attribute` table holds it. */
export type AttributeRow = typeof attribute.$inferSelect
/** An option as the `attribute_option` table holds it. */
export interface OptionRow {
  /** The option's id. */
  id: string
  /** The attribute it is an option of. */
  attributeId: string
  /** Its key, which step conditions refer to. */
  key: string
  /** Its name. */
  label: string
  /** How a person says it about themselves. */
  statement: string | null
  /** For an `idp` attribute: the claim value that selects it. */
  idpValue: string | null
  /** Order among the attribute's options. */
  position: number
}
type OptionRowMatchesTable = Assert<Same<OptionRow, typeof attributeOption.$inferSelect>>

/** An attribute as editors manage it, with its options in order. */
export type AttributeRecord = AttributeRow & {
  /** Its options, in order. Empty for a number. */
  options: OptionRow[]
}

async function loadRecords(activeOnly: boolean): Promise<AttributeRecord[]> {
  const rows = await db
    .select()
    .from(attribute)
    .where(activeOnly ? eq(attribute.state, 'active') : undefined)
    .orderBy(asc(attribute.position), asc(attribute.name))
  if (!rows.length) return []
  const options = await db
    .select()
    .from(attributeOption)
    .where(inArray(attributeOption.attributeId, rows.map((r) => r.id)))
    .orderBy(asc(attributeOption.position), asc(attributeOption.label))
  return rows.map((r) => ({ ...r, options: options.filter((o) => o.attributeId === r.id) }))
}

/** Every attribute, archived ones included, for the admin page. */
export const listAttributes = () => loadRecords(false)

const toSpec = (r: AttributeRecord): Attributes[string] => ({
  source: r.source as AttributeSource,
  kind: r.kind as 'choice' | 'number',
  ...(r.min !== null && { min: r.min }),
  ...(r.max !== null && { max: r.max }),
  ...(r.placeholder && { placeholder: r.placeholder }),
  name: r.name,
  question: r.question,
  noun: r.noun,
  values: Object.fromEntries(r.options.map((o) => [o.key, o.label])),
  statements: Object.fromEntries(r.options.filter((o) => o.statement).map((o) => [o.key, o.statement!])),
})

/**
 * The active attributes by key, in the shape graph-core works with (see conditions.ts). Archived attributes are left out, so a condition on one is
 * written as its key and never rules a step out (an unanswerable clause is treated as unknown).
 */
export async function loadAttributes(): Promise<Attributes> {
  return Object.fromEntries((await loadRecords(true)).map((r) => [r.key, toSpec(r)]))
}

const Key = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'Use lower case letters, digits and underscores, starting with a letter (at most 40)')
const OptionKey = z.string().regex(/^[a-z0-9][a-z0-9_]{0,39}$/, 'Option keys use lower case letters, digits and underscores (at most 40)')
const Text = (max: number, what: string) => z.string().trim().min(1, `Enter ${what}`).max(max)
const Optional = (max: number) => z.string().trim().max(max).transform((s) => s || null).nullish()

/** An attribute as an admin saves it, checked whole: a choice has at least two options with distinct keys, a number has none, and an attribute read from sign-in names its claim and each option's claim value. */
export const AttributeInput = z
  .object({
    /** Its key, which documents refer to. Fixed once the attribute exists. */
    key: Key,
    /** Its name. */
    name: Text(60, 'a name'),
    /** The question a person is asked. */
    question: Text(200, 'the question'),
    /** What the people are called in a sentence ("students"). */
    noun: Text(60, 'what the people are called'),
    /** One of the options, or a number. */
    kind: z.enum(['choice', 'number']),
    /** For a number: the lowest value allowed. */
    min: z.number().finite().nullish(),
    /** For a number: the highest value allowed. */
    max: z.number().finite().nullish(),
    /** For a number: the hint in the empty field. */
    placeholder: Optional(40),
    /** Who gives the value: the person, an admin, or the identity provider at sign-in. */
    source: z.enum(['self', 'admin', 'idp']),
    /** For `idp`: the claim the value is read from, as a dotted path. */
    idpClaim: Optional(100),
    /** For a choice: its options, in order. */
    options: z
      .array(
        z.object({
          /** The option's key, which documents refer to. */
          key: OptionKey,
          /** Its name. */
          label: Text(60, 'a label for each option'),
          /** How a person says it about themselves: "I am an international student". */
          statement: Optional(120),
          /** For `idp`: the claim value that selects it. */
          idpValue: Optional(200),
        }),
      )
      .max(50),
  })
  .superRefine((a, ctx) => {
    if (a.kind === 'choice' && a.options.length < 2) ctx.addIssue({ code: 'custom', message: 'A choice needs at least two options' })
    if (a.kind === 'number' && a.options.length) ctx.addIssue({ code: 'custom', message: 'A number has no options' })
    if (new Set(a.options.map((o) => o.key)).size !== a.options.length) ctx.addIssue({ code: 'custom', message: 'Two options have the same key' })
    if (a.min != null && a.max != null && a.min > a.max) ctx.addIssue({ code: 'custom', message: 'The lowest value is above the highest' })
    if (a.source === 'idp' && !a.idpClaim) ctx.addIssue({ code: 'custom', message: 'Name the sign-in claim the value comes from' })
    if (a.source === 'idp' && a.kind === 'choice' && a.options.some((o) => !o.idpValue)) ctx.addIssue({ code: 'custom', message: 'Give each option the claim value that selects it' })
  })
/** An attribute as an admin saves it (see `AttributeInput`). */
export type AttributeInputT = z.infer<typeof AttributeInput>

/**
 * Creates an attribute, or updates the one with this key. The key itself never changes, because conditions in documents refer to it. Options are matched
 * by key: new ones are added, changed ones updated, and missing ones removed together with the values people had chosen for them.
 */
export async function saveAttribute(input: unknown): Promise<AttributeRecord> {
  const parsed = AttributeInput.safeParse(input)
  if (!parsed.success) throw bad(parsed.error.issues[0]?.message ?? 'Check the attribute')
  const a = parsed.data
  const columns = {
    name: a.name,
    question: a.question,
    noun: a.noun,
    kind: a.kind,
    min: a.min ?? null,
    max: a.max ?? null,
    placeholder: a.placeholder ?? null,
    source: a.source,
    idpClaim: a.source === 'idp' ? a.idpClaim! : null,
  }
  const id = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(attribute).where(eq(attribute.key, a.key)).limit(1)
    if (existing && existing.kind !== a.kind) throw bad('An attribute cannot change between a choice and a number; make a new one')
    const [row] = existing
      ? await tx.update(attribute).set(columns).where(eq(attribute.id, existing.id)).returning()
      : await tx
          .insert(attribute)
          .values({ key: a.key, ...columns, position: (await tx.$count(attribute)) })
          .returning()
    const current = await tx.select().from(attributeOption).where(eq(attributeOption.attributeId, row!.id))
    const keep = new Set(a.options.map((o) => o.key))
    const gone = current.filter((o) => !keep.has(o.key)).map((o) => o.id)
    if (gone.length) await tx.delete(attributeOption).where(inArray(attributeOption.id, gone))
    for (const [position, o] of a.options.entries()) {
      const values = { label: o.label, statement: o.statement ?? null, idpValue: a.source === 'idp' ? (o.idpValue ?? null) : null, position }
      const found = current.find((c) => c.key === o.key)
      if (found) await tx.update(attributeOption).set(values).where(eq(attributeOption.id, found.id))
      else await tx.insert(attributeOption).values({ attributeId: row!.id, key: o.key, ...values })
    }
    // A value someone gave under the old source would now be wrong about who set it, so it goes.
    if (existing && existing.source !== a.source) await tx.delete(memberAttribute).where(eq(memberAttribute.attributeId, row!.id))
    return row!.id
  })
  const [saved] = (await listAttributes()).filter((r) => r.id === id)
  return saved!
}

/** Archives or restores an attribute. Archived attributes are not asked about and no longer rule steps out; people's values are kept. */
export async function setAttributeState(id: string, state: 'active' | 'archived'): Promise<AttributeRecord> {
  const [row] = await db.update(attribute).set({ state }).where(eq(attribute.id, id)).returning({ id: attribute.id })
  if (!row) throw new GraphQLError('Attribute not found', { extensions: { code: 'NOT_FOUND' } })
  const [saved] = (await listAttributes()).filter((r) => r.id === id)
  return saved!
}

/** Moves attributes into the given order (by id). Ids not listed keep their place after the listed ones. */
export async function reorderAttributes(ids: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    for (const [position, id] of ids.entries()) await tx.update(attribute).set({ position }).where(eq(attribute.id, id))
  })
}

/** A person's values as graph-core reads them (attribute key → option key or number), and who set each one. */
export type MemberValues = {
  /** The values, by attribute key. */
  answers: Answers
  /** Who set each value, by attribute key. */
  sources: Record<string, AttributeSource>
}

/** Reads a person's values for the active attributes. */
export async function memberValues(userId: string): Promise<MemberValues> {
  const rows = await db
    .select({ key: attribute.key, optionKey: attributeOption.key, numberValue: memberAttribute.numberValue, source: memberAttribute.source })
    .from(memberAttribute)
    .innerJoin(attribute, and(eq(attribute.id, memberAttribute.attributeId), eq(attribute.state, 'active')))
    .leftJoin(attributeOption, eq(attributeOption.id, memberAttribute.optionId))
    .where(eq(memberAttribute.userId, userId))
  const answers: Answers = {}
  const sources: Record<string, AttributeSource> = {}
  for (const r of rows) {
    const value = r.optionKey ?? (r.numberValue !== null ? String(r.numberValue) : null)
    if (value === null) continue
    answers[r.key] = value
    sources[r.key] = r.source as AttributeSource
  }
  return { answers, sources }
}

/**
 * Writes values for the attributes of one source, keyed by attribute key. Values are checked against the attribute (an option of it, or a number in its
 * range) and anything else is dropped; an empty string clears a value. Attributes of other sources are never touched, so a person cannot overwrite what
 * an admin or the provider set, and an admin cannot set what a person answers for themselves.
 */
async function writeValues(userId: string, source: AttributeSource, input: Record<string, unknown>, replaceAll = false): Promise<void> {
  const records = (await loadRecords(true)).filter((r) => r.source === source)
  const specs = Object.fromEntries(records.map((r) => [r.key, toSpec(r)]))
  const clean = cleanAnswers(input, specs)
  const cleared = new Set(Object.entries(input).filter(([k, v]) => v === '' && k in specs).map(([k]) => k))
  await db.transaction(async (tx) => {
    for (const r of records) {
      const value = clean[r.key]
      if (value === undefined) {
        if (replaceAll || cleared.has(r.key)) await tx.delete(memberAttribute).where(and(eq(memberAttribute.userId, userId), eq(memberAttribute.attributeId, r.id)))
        continue
      }
      const option = r.kind === 'choice' ? r.options.find((o) => o.key === value) : undefined
      const row = { optionId: option?.id ?? null, numberValue: r.kind === 'number' ? Number(value) : null, source, updatedAt: new Date() }
      await tx
        .insert(memberAttribute)
        .values({ userId, attributeId: r.id, ...row })
        .onConflictDoUpdate({ target: [memberAttribute.userId, memberAttribute.attributeId], set: row })
    }
  })
}

/** What a person says about themselves. Only `self` attributes are written. */
export const saveOwnValues = (userId: string, input: unknown) => writeValues(userId, 'self', toRecord(input))

/** What an admin sets for a person. Only `admin` attributes are written. */
export const saveAdminValues = (userId: string, input: unknown) => writeValues(userId, 'admin', toRecord(input))

const toRecord = (input: unknown): Record<string, unknown> => (input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {})

/**
 * Works out a person's `idp` values from the claims the provider sent at sign-in. The claim may be a dotted path (`org.level`). A choice takes the first option whose claim value appears in the
 * claim (a string or a list, such as Keycloak groups); a number reads the claim as a number. A claim that is missing or matches nothing clears the value,
 * so leaving a group in the directory takes the person out of the cohort at their next sign-in.
 */
export function valuesFromClaims(records: Pick<AttributeRecord, 'key' | 'kind' | 'idpClaim' | 'options'>[], claims: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of records) {
    if (!r.idpClaim) continue
    const raw = r.idpClaim.split('.').reduce<unknown>((v, part) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[part] : undefined), claims)
    const values = (Array.isArray(raw) ? raw : [raw]).filter((v): v is string | number => typeof v === 'string' || typeof v === 'number').map(String)
    if (r.kind === 'number') {
      if (values[0] !== undefined) out[r.key] = values[0]
      continue
    }
    const match = r.options.find((o) => o.idpValue !== null && values.includes(o.idpValue))
    if (match) out[r.key] = match.key
  }
  return out
}

/** Replaces a person's `idp` values from their sign-in claims. */
export async function applyProviderValues(userId: string, claims: Record<string, unknown>): Promise<void> {
  const records = (await loadRecords(true)).filter((r) => r.source === 'idp')
  if (!records.length) return
  await writeValues(userId, 'idp', valuesFromClaims(records, claims), true)
}

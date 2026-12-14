/**
 * The words readers see that each organisation names its own way, stored over graph-core's defaults.
 *
 * @module
 */

import { GraphQLError } from 'graphql'
import { inArray } from 'drizzle-orm'
import { LabelsInput, labelsWith, type Labels } from '@purratrix/graph-core'
import { db, siteLabel } from './db.ts'

/** Every label, stored values over the defaults. */
export async function loadLabels(): Promise<Labels> {
  const rows = await db.select().from(siteLabel)
  return labelsWith(Object.fromEntries(rows.map((r) => [r.key, r.value])))
}

/** Saves the labels given; an empty one goes back to its default. Labels not given are left as they are. */
export async function setLabels(input: unknown): Promise<Labels> {
  const parsed = LabelsInput.safeParse(input)
  if (!parsed.success) throw new GraphQLError('Labels are one line of plain text, up to 40 characters', { extensions: { code: 'BAD_USER_INPUT' } })
  const entries = Object.entries(parsed.data) as [string, string][]
  await db.transaction(async (tx) => {
    const cleared = entries.filter(([, v]) => !v).map(([k]) => k)
    if (cleared.length) await tx.delete(siteLabel).where(inArray(siteLabel.key, cleared))
    for (const [key, value] of entries.filter(([, v]) => v)) {
      await tx.insert(siteLabel).values({ key, value }).onConflictDoUpdate({ target: siteLabel.key, set: { value } })
    }
  })
  return loadLabels()
}

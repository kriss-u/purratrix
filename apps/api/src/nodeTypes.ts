/**
 * Changing how node types are named and drawn, from the admin's Node types page.
 *
 * @module
 */

import { NODE_GROUPS, type NodeSpec } from '@purratrix/graph-core'
import { GraphQLError } from 'graphql'
import { and, eq } from 'drizzle-orm'
import { db, registryEntry } from './db.ts'

const HEX = /^#[0-9A-Fa-f]{6}$/
const GROUP_KEYS: readonly string[] = NODE_GROUPS.map((g) => g.key)

function bad(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })
}

/** What an admin can change about a node type. */
export type NodeTypeInput = {
  /** The type to change. Keys never change. */
  key: string
  /** Its name in the legend and the palette. */
  name: string
  /** What a step of this type means to a reader, for the legend. */
  meaning: string
  /** The legend group it is listed under (graph-core's `NodeGroupKey`). */
  group: string
  /** Its place within the group, 0 to 99; left out keeps the saved one. */
  order?: number | null
  /** Its fill colour. */
  fill: string
  /** Its border colour. */
  border: string
  /** Its border width, in pixels. */
  borderWidth: number
}

/**
 * Changes how an existing node type is named, explained, grouped and drawn. Its key, shape and icon stay as they are, since steps and the editor rely on them.
 * Marks the type as edited, so re-seeding keeps the editor's changes instead of putting the defaults back.
 */
export async function saveNodeType(input: NodeTypeInput) {
  const [row] = await db
    .select()
    .from(registryEntry)
    .where(and(eq(registryEntry.kind, 'node'), eq(registryEntry.key, input.key), eq(registryEntry.state, 'active')))
    .limit(1)
  if (!row) throw new GraphQLError('There is no node type with that key', { extensions: { code: 'NOT_FOUND' } })
  const spec = row.spec as NodeSpec

  const name = input.name.trim()
  if (!name || name.length > 40) bad('Give the node type a name of up to 40 characters')
  const meaning = input.meaning.trim().replace(/\s+/g, ' ')
  if (!meaning || meaning.length > 200) bad('Describe what it means to a reader in up to 200 characters')
  if (!input.group || !GROUP_KEYS.includes(input.group)) bad('Choose which legend group it belongs to')
  const order = input.order ?? spec.order ?? 0
  if (!Number.isInteger(order) || order < 0 || order > 99) bad('The position must be a whole number from 0 to 99')
  // A container may have no fill at all, so the map shows through it.
  if (!(HEX.test(input.fill) || (input.fill === 'transparent' && spec.fill === 'transparent'))) bad('The fill must be a colour like #FDE047')
  if (!HEX.test(input.border)) bad('The border must be a colour like #000000')
  if (!(input.borderWidth >= 0.5 && input.borderWidth <= 4)) bad('The border width must be between 0.5 and 4')

  const next: NodeSpec = {
    ...spec,
    name,
    meaning,
    group: input.group as NodeSpec['group'],
    order,
    fill: input.fill,
    border: input.border,
    borderWidth: Math.round(input.borderWidth * 2) / 2,
    editedAt: new Date().toISOString(),
  }
  const [saved] = await db
    .update(registryEntry)
    .set({ spec: next })
    .where(and(eq(registryEntry.kind, 'node'), eq(registryEntry.key, input.key)))
    .returning()
  return saved!
}

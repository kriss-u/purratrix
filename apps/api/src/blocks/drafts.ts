import { blockProblems, deriveBlockEnds, parseRoadmapDoc, RoadmapDoc, type RoadmapDocT } from '@ecm/graph-core'
import { GraphQLError } from 'graphql'
import { and, desc, eq, sql } from 'drizzle-orm'
import { block, blockVersion, db, roadmap } from '../db.js'
import { activeNodeTypes } from '../drafts.js'
import { slugify } from '../programs.js'
import { emptyBlockDoc } from './shared.js'

/**
 * Returns the block's draft, creating it from the newest version (or from a one step document).
 */
export async function getOrCreateBlockDraft(blockId: string) {
  const [found] = await db.select().from(block).where(eq(block.id, blockId)).limit(1)
  if (!found) throw new GraphQLError('Shared block not found', { extensions: { code: 'NOT_FOUND' } })
  const [existing] = await db.select().from(blockVersion).where(and(eq(blockVersion.blockId, blockId), eq(blockVersion.state, 'draft'))).limit(1)
  if (existing) return existing
  const [latest] = await db.select().from(blockVersion).where(eq(blockVersion.blockId, blockId)).orderBy(desc(blockVersion.number)).limit(1)
  const doc = latest ? parseRoadmapDoc(latest.doc) : emptyBlockDoc()
  const ends = deriveBlockEnds(doc)
  const [created] = await db
    .insert(blockVersion)
    .values({ blockId, number: (latest?.number ?? 0) + 1, state: 'draft', doc, ...ends })
    .returning()
  return created!
}

/**
 * Creates a block with a unique web-safe slug and a one step draft.
 */
export async function createBlock(title: string) {
  const trimmed = title.trim().replace(/\s+/g, ' ')
  if (!trimmed || trimmed.length > 100) throw new GraphQLError('Give the block a title of up to 100 characters', { extensions: { code: 'BAD_USER_INPUT' } })
  const base = slugify(trimmed) || 'block'
  let slug = base
  for (let i = 2; (await db.select({ id: block.id }).from(block).where(eq(block.slug, slug)).limit(1)).length; i++) slug = `${base}-${i}`
  const [created] = await db.insert(block).values({ slug, title: trimmed }).returning()
  await getOrCreateBlockDraft(created!.id)
  return created!
}

/**
 * Creates a block that is already published, from a ready document. Used when steps that were drawn inside a roadmap become a shared block.
 */
export async function createPublishedBlock(input: { title: string; doc: RoadmapDocT; entryNodeId: string; exitNodeId: string }) {
  const created = await createBlock(input.title)
  await db.delete(blockVersion).where(eq(blockVersion.blockId, created.id))
  await db.insert(blockVersion).values({ blockId: created.id, number: 1, state: 'published', doc: input.doc, entryNodeId: input.entryNodeId, exitNodeId: input.exitNodeId })
  return created
}

/**
 * Saves a block's draft if the caller's revision is current. Throws a CONFLICT error otherwise.
 */
export async function saveBlockDraft(blockId: string, input: unknown, baseRev: number) {
  const parsed = RoadmapDoc.safeParse(input)
  if (!parsed.success) {
    throw new GraphQLError(`Invalid document: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`, { extensions: { code: 'BAD_USER_INPUT' } })
  }
  const draft = await getOrCreateBlockDraft(blockId)
  const updated = await db
    .update(blockVersion)
    .set({ doc: parsed.data, ...deriveBlockEnds(parsed.data), rev: sql`${blockVersion.rev} + 1` })
    .where(and(eq(blockVersion.id, draft.id), eq(blockVersion.rev, baseRev)))
    .returning({ id: blockVersion.id })
  if (updated.length === 0) throw new GraphQLError('The draft changed since you loaded it', { extensions: { code: 'CONFLICT' } })
  return { rev: baseRev + 1, problems: blockProblems(parsed.data, await activeNodeTypes()) }
}

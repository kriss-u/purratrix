import { GraphQLError } from 'graphql'
import { eq } from 'drizzle-orm'
import { block, db, roadmap } from '../db.js'
import { blockUsage } from './queries.js'
import { refreshDependants } from './publish.js'

/**
 * Changes a block's title. The title is the label of its group in every roadmap that places it, so those are compiled again.
 */
export async function renameBlock(blockId: string, title: string) {
  const trimmed = title.trim().replace(/\s+/g, ' ')
  if (!trimmed || trimmed.length > 100) throw new GraphQLError('Give the block a title of up to 100 characters', { extensions: { code: 'BAD_USER_INPUT' } })
  const [updated] = await db.update(block).set({ title: trimmed }).where(eq(block.id, blockId)).returning({ id: block.id })
  if (!updated) throw new GraphQLError('Shared block not found', { extensions: { code: 'NOT_FOUND' } })
  await refreshDependants(blockId)
}

/**
 * Archives a block so it can no longer be placed. Refused while any roadmap places it, since they would lose it.
 */
export async function archiveBlock(blockId: string) {
  const usage = await blockUsage(blockId)
  if (usage.length > 0) {
    throw new GraphQLError(`${usage.length} roadmap${usage.length === 1 ? ' still places' : 's still place'} this block. Remove it from ${usage.length === 1 ? 'that roadmap' : 'those roadmaps'} first.`, { extensions: { code: 'CONFLICT' } })
  }
  await db.update(block).set({ state: 'archived' }).where(eq(block.id, blockId))
}

/**
 * Brings an archived block back.
 */
export async function restoreBlock(blockId: string) {
  await db.update(block).set({ state: 'active' }).where(eq(block.id, blockId))
}

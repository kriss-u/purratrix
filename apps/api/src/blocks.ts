import { blockProblems, compileRoadmap, deriveBlockEnds, parseRoadmapDoc, RoadmapDoc, type BlockInput, type NodeSpec, type Registry, type RoadmapDocT } from '@ecm/graph-core'
import { GraphQLError } from 'graphql'
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { block, blockVersion, db, program, registryEntry, roadmap, roadmapPublished, roadmapVersion } from './db.js'
import { activeNodeTypes, emptyDoc } from './drafts.js'
import { slugify } from './programs.js'
import { roadmapTermDates } from './terms.js'
import { resizeSharedBlocks } from '../../web/src/components/editor/arrangeDoc'

/** The kinds of problem that make a roadmap unpublishable, so a block change that would cause one is refused. */
const BLOCKING_KINDS = new Set(['unknown_type', 'block_missing', 'inline_shared_group'])

/**
 * The starting document for a new block: a single step that is both where the route enters and where it leaves.
 */
function emptyBlockDoc(): RoadmapDocT {
  const doc = emptyDoc()
  // The one step starts and ends the block, marked the way a roadmap marks its start and end.
  return { ...doc, stages: [], nodes: doc.nodes.map((n) => ({ ...n, startLine: { side: 'left' as const, length: 40 }, endLine: { side: 'right' as const, length: 40 } })) }
}

/** The look of every active node type, for fitting a block's steps to their text. */
async function nodeSpecs(): Promise<Record<string, NodeSpec>> {
  const rows = await db.select({ key: registryEntry.key, spec: registryEntry.spec }).from(registryEntry).where(and(eq(registryEntry.kind, 'node'), eq(registryEntry.state, 'active')))
  return Object.fromEntries(rows.map((r) => [r.key, r.spec as NodeSpec]))
}

/**
 * Loads the newest published version of every active block that the document places, ready for the compiler.
 * A block that is archived, or has never been published, is left out, so the compiler reports it as missing.
 */
export async function blocksForDoc(doc: unknown): Promise<Map<string, BlockInput>> {
  const ids = [...new Set(((doc as { nodes?: { source?: string; blockId?: string }[] })?.nodes ?? []).flatMap((n) => (n.source === 'block' && n.blockId ? [n.blockId] : [])))]
  const out = new Map<string, BlockInput>()
  if (ids.length === 0) return out
  const rows = await db
    .select({ id: block.id, title: block.title, doc: blockVersion.doc, entry: blockVersion.entryNodeId, exit: blockVersion.exitNodeId })
    .from(block)
    .innerJoin(blockVersion, and(eq(blockVersion.blockId, block.id), eq(blockVersion.state, 'published')))
    .where(and(inArray(block.id, ids), eq(block.state, 'active')))
  const specs = await nodeSpecs()
  for (const r of rows) out.set(r.id, { id: r.id, title: r.title, doc: parseRoadmapDoc(r.doc), entryNodeId: r.entry, exitNodeId: r.exit, specs })
  return out
}

/**
 * Lists every block, archived ones included, with whether it has a published version and how many roadmaps place it.
 */
export async function listBlocks() {
  const rows = await db.select().from(block).orderBy(asc(block.title))
  const published = new Set(
    (await db.select({ id: blockVersion.blockId }).from(blockVersion).where(eq(blockVersion.state, 'published'))).map((r) => r.id),
  )
  const out = []
  for (const b of rows) {
    out.push({ id: b.id, slug: b.slug, title: b.title, state: b.state, isPublished: published.has(b.id), inUse: (await blockUsage(b.id)).length })
  }
  return out
}

/**
 * The roadmaps that place a block, in their draft, their published version or both.
 */
export async function blockUsage(blockId: string) {
  const result = await db.execute<{ roadmap_id: string; state: string }>(sql`
    SELECT DISTINCT roadmap_id, state
    FROM roadmap_version
    WHERE state IN ('draft', 'published')
      AND jsonb_path_exists(doc, '$.nodes[*] ? (@.blockId == $b)', jsonb_build_object('b', ${blockId}::text))
  `)
  const byRoadmap = new Map<string, { inDraft: boolean; inPublished: boolean }>()
  for (const r of result.rows) {
    const entry = byRoadmap.get(r.roadmap_id) ?? { inDraft: false, inPublished: false }
    if (r.state === 'draft') entry.inDraft = true
    else entry.inPublished = true
    byRoadmap.set(r.roadmap_id, entry)
  }
  if (byRoadmap.size === 0) return []
  const rows = await db
    .select({ id: roadmap.id, title: roadmap.title, program: program.name, degree: roadmap.degree })
    .from(roadmap)
    .innerJoin(program, eq(program.id, roadmap.programId))
    .where(inArray(roadmap.id, [...byRoadmap.keys()]))
    .orderBy(asc(program.name))
  return rows.map((r) => ({ ...r, ...byRoadmap.get(r.id)! }))
}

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

/** The registry the layout needs: how each node type looks and the connector kinds, read from the database. */
async function layoutRegistry(): Promise<Registry & { nodeKeys: Set<string> }> {
  const rows = await db.select({ kind: registryEntry.kind, key: registryEntry.key, spec: registryEntry.spec }).from(registryEntry).where(eq(registryEntry.state, 'active'))
  const pick = (kind: string) => Object.fromEntries(rows.filter((r) => r.kind === kind).map((r) => [r.key, r.spec]))
  const nodes = pick('node') as Registry['nodes']
  return { nodes, connectors: pick('connector') as Registry['connectors'], nodeKeys: new Set(Object.keys(nodes)) }
}

/**
 * Compiles every roadmap that has a published version placing the block, using `candidate` in place of the block's published version when given.
 * Returns each roadmap's graph, and the titles of the ones that would come out unpublishable.
 */
async function compileDependants(blockId: string, candidate?: BlockInput) {
  const rows = await db
    .select({ roadmapId: roadmapVersion.roadmapId, versionId: roadmapVersion.id, doc: roadmapVersion.doc, title: roadmap.title })
    .from(roadmapPublished)
    .innerJoin(roadmapVersion, eq(roadmapVersion.id, roadmapPublished.versionId))
    .innerJoin(roadmap, eq(roadmap.id, roadmapPublished.roadmapId))
    .where(sql`jsonb_path_exists(${roadmapVersion.doc}, '$.nodes[*] ? (@.blockId == $b)', jsonb_build_object('b', ${blockId}::text))`)
  const types = await activeNodeTypes()
  const results = []
  for (const r of rows) {
    const blocks = await blocksForDoc(r.doc)
    if (candidate) blocks.set(blockId, candidate)
    const { graph, issues } = compileRoadmap(r.doc, types, await roadmapTermDates(r.roadmapId), blocks)
    results.push({ roadmapId: r.roadmapId, versionId: r.versionId, doc: r.doc, title: r.title, graph, blocked: issues.some((i) => BLOCKING_KINDS.has(i.kind)) })
  }
  return results
}

/**
 * Compiles the published roadmaps that place a block again, so they pick up its newest published version (or title).
 */
async function refreshDependants(blockId: string) {
  const registry = await layoutRegistry()
  for (const r of await compileDependants(blockId)) {
    const blocks = await blocksForDoc(r.doc)
    let doc: RoadmapDocT = parseRoadmapDoc(r.doc)
    let graph = r.graph
    // Only the placed block's size follows the block; nothing is moved. If the block now overlaps something, the author is told in the editor.
    // If this goes wrong or would leave the roadmap unable to compile, the roadmap keeps its stored document and is only compiled with the new block.
    try {
      const arranged = resizeSharedBlocks(doc, registry, blocks)
      const compiled = compileRoadmap(arranged, registry.nodeKeys, await roadmapTermDates(r.roadmapId), blocks)
      if (!compiled.issues.some((i) => BLOCKING_KINDS.has(i.kind))) {
        doc = arranged
        graph = compiled.graph
      }
    } catch (err) {
      console.error(`Could not update roadmap ${r.roadmapId} after a shared block changed:`, err)
    }
    await db.transaction(async (tx) => {
      await tx.update(roadmapVersion).set({ doc }).where(eq(roadmapVersion.id, r.versionId))
      await tx
        .update(roadmapPublished)
        .set({ graph, compileRev: sql`${roadmapPublished.compileRev} + 1`, compiledAt: new Date() })
        .where(eq(roadmapPublished.roadmapId, r.roadmapId))
    })
  }
}

/**
 * Publishes a block's draft. Every roadmap that places the block follows it at once, so the change is refused if the block is not ready or if
 * a published roadmap would stop compiling. Those roadmaps are compiled again before this returns.
 */
export async function publishBlock(blockId: string) {
  const draft = await getOrCreateBlockDraft(blockId)
  const [row] = await db.select().from(block).where(eq(block.id, blockId)).limit(1)
  const doc = parseRoadmapDoc(draft.doc)
  const problems = blockProblems(doc, await activeNodeTypes())
  if (problems.length) return { ok: false, problems, blockedRoadmaps: [] as string[] }
  const candidate: BlockInput = { id: blockId, title: row!.title, doc, ...deriveBlockEnds(doc) }
  const blockedRoadmaps = (await compileDependants(blockId, candidate)).filter((r) => r.blocked).map((r) => r.title)
  if (blockedRoadmaps.length) return { ok: false, problems: [], blockedRoadmaps }
  await db.transaction(async (tx) => {
    await tx.update(blockVersion).set({ state: 'archived' }).where(and(eq(blockVersion.blockId, blockId), eq(blockVersion.state, 'published')))
    await tx.update(blockVersion).set({ state: 'published' }).where(eq(blockVersion.id, draft.id))
  })
  await refreshDependants(blockId)
  // As when a roadmap is published: editing carries on in a new draft, whose revision the open editor needs for its next save.
  const next = await getOrCreateBlockDraft(blockId)
  return { ok: true, problems: [], blockedRoadmaps: [] as string[], draft: { rev: next.rev, versionId: next.id } }
}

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

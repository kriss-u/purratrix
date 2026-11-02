import { compileRoadmap, parseRoadmapDoc, RoadmapDoc, type CompileIssue, type RoadmapDocT } from '@ecm/graph-core'
import { GraphQLError } from 'graphql'
import { prisma } from './db.js'
import type { Prisma } from './generated/prisma/client.js'

const BLOCKING_KINDS = new Set(['unknown_type', 'block_unsupported'])

/**
 * Builds the starting document for a new roadmap: one key step on the route and one stage.
 */
export function emptyDoc(): RoadmapDocT {
  return {
    schemaVersion: 1,
    rootNodeId: 'n1',
    stages: [{ id: 'st1', label: 'Explore', x: 40, y: 60, h: 64 }],
    nodes: [
      {
        source: 'inline',
        id: 'n1',
        typeKey: 'key_step',
        x: 70,
        y: 60,
        w: 170,
        h: 64,
        anytime: false,
        content: { title: 'Start here', why: '', links: [], requirement: 'required', rule: null },
      },
    ],
    edges: [],
  }
}

/**
 * Turns a program and degree into a URL slug.
 */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Lists the node type keys that are currently active in the registry.
 */
async function activeNodeTypes(): Promise<Set<string>> {
  const rows = await prisma.registryEntry.findMany({ where: { kind: 'node', state: 'active' } })
  return new Set(rows.map((r) => r.key))
}

/**
 * Returns the roadmap's draft, creating it from the latest published version or from an empty document.
 */
export async function getOrCreateDraft(roadmapId: string) {
  const existing = await prisma.roadmapVersion.findFirst({ where: { roadmapId, state: 'draft' } })
  if (existing) return existing
  const latest = await prisma.roadmapVersion.findFirst({
    where: { roadmapId },
    orderBy: { number: 'desc' },
  })
  const doc = latest ? parseRoadmapDoc(latest.doc) : emptyDoc()
  return prisma.roadmapVersion.create({
    data: {
      roadmapId,
      number: (latest?.number ?? 0) + 1,
      state: 'draft',
      doc: doc as unknown as Prisma.InputJsonValue,
    },
  })
}

/**
 * Compiles a document against the active registry and returns the problems an editor should see.
 */
export async function checkDoc(doc: unknown): Promise<{ issues: CompileIssue[]; heldBack: string[] }> {
  const { graph, issues } = compileRoadmap(doc, await activeNodeTypes())
  return { issues, heldBack: graph.heldBack }
}

/**
 * Saves a draft document if the caller's revision is current. Throws a CONFLICT error otherwise.
 */
export async function saveDraft(roadmapId: string, input: unknown, baseRev: number) {
  const parsed = RoadmapDoc.safeParse(input)
  if (!parsed.success) {
    throw new GraphQLError(`Invalid roadmap document: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`, {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  const doc = parsed.data
  const draft = await getOrCreateDraft(roadmapId)
  const updated = await prisma.roadmapVersion.updateMany({
    where: { id: draft.id, rev: baseRev },
    data: { doc: doc as unknown as Prisma.InputJsonValue, rev: { increment: 1 } },
  })
  if (updated.count === 0) {
    throw new GraphQLError('The draft changed since you loaded it', { extensions: { code: 'CONFLICT' } })
  }
  const { issues } = await checkDoc(doc)
  return { rev: baseRev + 1, issues }
}

/**
 * Publishes the draft if the publish check passes. Held back nodes need an explicit confirmation.
 */
export async function publishDraft(roadmapId: string, confirmHeldBack: boolean) {
  const draft = await getOrCreateDraft(roadmapId)
  const { graph, issues } = compileRoadmap(draft.doc, await activeNodeTypes())
  const blocking = issues.filter((i) => BLOCKING_KINDS.has(i.kind))
  if (blocking.length) return { ok: false, needsConfirm: false, issues, heldBack: graph.heldBack }
  if (graph.heldBack.length && !confirmHeldBack) {
    return { ok: false, needsConfirm: true, issues, heldBack: graph.heldBack }
  }
  await prisma.$transaction(async (tx) => {
    await tx.roadmapVersion.updateMany({
      where: { roadmapId, state: 'published' },
      data: { state: 'archived' },
    })
    await tx.roadmapVersion.update({ where: { id: draft.id }, data: { state: 'published' } })
    await tx.roadmap.update({ where: { id: roadmapId }, data: { publishedVersionId: draft.id } })
    await tx.roadmapPublished.upsert({
      where: { roadmapId },
      update: { versionId: draft.id, graph: graph as unknown as Prisma.InputJsonValue, compileRev: { increment: 1 }, compiledAt: new Date() },
      create: { roadmapId, versionId: draft.id, compileRev: 1, graph: graph as unknown as Prisma.InputJsonValue },
    })
  })
  return { ok: true, needsConfirm: false, issues, heldBack: graph.heldBack }
}

/**
 * Creates a roadmap with a unique slug and an empty draft.
 */
export async function createRoadmap(input: { title: string; program: string; degree: string }) {
  const base = slugify(`${input.program} ${input.degree}`) || 'roadmap'
  let slug = base
  for (let i = 2; await prisma.roadmap.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`
  const roadmap = await prisma.roadmap.create({ data: { ...input, slug } })
  await getOrCreateDraft(roadmap.id)
  return roadmap
}

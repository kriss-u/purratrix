import { INHERITED_EDGE_FIELDS, INHERITED_NODE_FIELDS, MAX_REF_DEPTH, type DocNodeT, type RoadmapDocT } from './schema.ts'

/** A bucket as the compiler needs it: a document whose steps are the masters that roadmaps link to. */
export type BucketInput = {
  /** The bucket's id, as documents name it in `ref.bucketId`. */
  id: string
  /** Its title, for messages. */
  title: string
  /** Its published document. */
  doc: RoadmapDocT
}

/** A link that couldn't be followed. The step keeps the values it has, so nothing disappears; the editor shows the issue. */
export type LinkIssue = {
  /** Why: the master is gone (`ref_missing`), links go round in a circle (`ref_cycle`), or there are more than `MAX_REF_DEPTH` levels. */
  kind: 'ref_missing' | 'ref_cycle' | 'ref_too_deep'
  /** The step whose link it is. */
  nodeId?: string
  /** The problem in words, for the editor. */
  message: string
}

/** A document with its links followed (see `resolveRefs`). */
export type ResolvedDoc = {
  /** The document, each linked step showing its master's values for the fields it doesn't override. */
  doc: RoadmapDocT
  /** Links that couldn't be followed. */
  issues: LinkIssue[]
}

type Inline = Extract<DocNodeT, { source: 'inline' }>
type Edge = RoadmapDocT['edges'][number]

const isInline = (n: DocNodeT): n is Inline => n.source === 'inline'
const CONTENT_FIELDS = new Set(['title', 'details', 'links', 'checkedOn', 'condition', 'deadline', 'conditionText'])

/** True when the document links to nothing, so reading links changes nothing. */
export const hasLinks = (doc: RoadmapDocT) => doc.nodes.some((n) => isInline(n) && n.ref) || doc.edges.some((e) => e.ref)

/** The steps of an item: its listed members, or the root and everything inside it. */
export function itemMembers(doc: RoadmapDocT, rootId: string, memberIds?: string[]): string[] {
  if (memberIds?.length) return [...new Set([rootId, ...memberIds])]
  const out = [rootId]
  for (let i = 0; i < out.length; i++) for (const n of doc.nodes) if (n.parentId === out[i] && !out.includes(n.id)) out.push(n.id)
  return out
}

/**
 * Reads every link in a roadmap (or in a bucket, which may link to other buckets): a step or connector that is an instance takes each field that is not in
 * its `overrides` from its master. The master is read the same way first, so a chain of instances works up to `MAX_REF_DEPTH` levels; a loop is reported.
 * Steps of an imported item that are new in the master are added, unless the author removed them (`hiddenRefs`). A master that is gone is reported and the
 * instance keeps the values it has, so nothing disappears. A document with no links is returned as it is.
 */
export function resolveRefs(doc: RoadmapDocT, buckets?: Map<string, BucketInput>): ResolvedDoc {
  const issues: LinkIssue[] = []
  return { doc: resolve(doc, buckets, [], issues), issues }
}

function resolve(doc: RoadmapDocT, buckets: Map<string, BucketInput> | undefined, trail: string[], issues: LinkIssue[]): RoadmapDocT {
  if (!hasLinks(doc)) return doc
  if (trail.length >= MAX_REF_DEPTH) {
    issues.push({ kind: 'ref_too_deep', message: `Items are linked more than ${MAX_REF_DEPTH} levels deep.` })
    return doc
  }
  const masters = new Map<string, RoadmapDocT | null>()
  const master = (bucketId: string, nodeId?: string): RoadmapDocT | null => {
    if (!masters.has(bucketId)) {
      const b = buckets?.get(bucketId)
      if (trail.includes(bucketId)) {
        issues.push({ kind: 'ref_cycle', nodeId, message: 'Items link to each other in a loop.' })
        masters.set(bucketId, null)
      } else masters.set(bucketId, b ? resolve(b.doc, buckets, [...trail, bucketId], issues) : null)
    }
    return masters.get(bucketId) ?? null
  }

  let nodes = doc.nodes.slice()
  let edges = doc.edges.slice()
  const hidden = new Set(doc.hiddenRefs ?? [])

  // Steps and connectors that the master has gained since the item was imported.
  for (const a of doc.nodes) {
    if (!isInline(a) || !a.ref || a.ref.anchorId) continue
    const m = master(a.ref.bucketId, a.id)
    const item = m?.items?.find((i) => i.rootId === a.ref!.nodeId)
    if (!m || !item) continue
    const members = itemMembers(m, item.rootId, item.memberIds)
    const instanceOf = new Map<string, string>([[item.rootId, a.id]])
    for (const n of nodes) if (isInline(n) && n.ref?.anchorId === a.id && n.ref.bucketId === a.ref.bucketId) instanceOf.set(n.ref.nodeId, n.id)
    for (const id of members) {
      const src = m.nodes.find((n) => n.id === id)
      if (id === item.rootId || !src || !isInline(src) || instanceOf.has(id)) continue
      const newId = `${a.id}/${id}`
      if (hidden.has(newId) || nodes.some((n) => n.id === newId)) continue
      instanceOf.set(id, newId)
    }
    for (const id of members) {
      const newId = instanceOf.get(id)
      const src = m.nodes.find((n) => n.id === id)
      if (!newId || !src || !isInline(src) || nodes.some((n) => n.id === newId)) continue
      const parent = src.parentId ? (instanceOf.get(src.parentId) ?? a.id) : a.id
      nodes.push({ ...src, id: newId, parentId: parent, stageId: undefined, ref: { bucketId: a.ref.bucketId, nodeId: id, anchorId: a.id }, overrides: [] })
    }
    for (const e of m.edges) {
      const s = instanceOf.get(e.source)
      const t = instanceOf.get(e.target)
      const newId = `${a.id}/${e.id}`
      if (!s || !t || edges.some((x) => x.ref?.bucketId === a.ref!.bucketId && x.ref.edgeId === e.id && x.source === s && x.target === t) || edges.some((x) => x.id === newId) || hidden.has(newId)) continue
      edges.push({ ...e, id: newId, source: s, target: t, ref: { bucketId: a.ref.bucketId, edgeId: e.id }, overrides: [] })
    }
  }

  const byId = new Map(nodes.map((n) => [n.id, n] as const))
  nodes = nodes.map((n) => {
    if (!isInline(n) || !n.ref) return n
    const m = master(n.ref.bucketId, n.id)
    const src = m?.nodes.find((x) => x.id === n.ref!.nodeId)
    if (!m || !src || !isInline(src)) {
      issues.push({ kind: 'ref_missing', nodeId: n.id, message: 'The shared step this one is linked to is no longer there. It keeps its last values.' })
      return n
    }
    const own = new Set(n.overrides ?? [])
    const next: Inline = { ...n, content: { ...n.content } }
    // Where an item's steps sit follows the item's root: the offset from the master's root is kept, whichever place the root is put.
    const anchor = n.ref.anchorId ? byId.get(n.ref.anchorId) : undefined
    const anchorSrc = anchor && isInline(anchor) && anchor.ref ? m.nodes.find((x) => x.id === anchor.ref!.nodeId) : undefined
    for (const f of INHERITED_NODE_FIELDS) {
      if (own.has(f)) continue
      if (f === 'x' || f === 'y') {
        if (anchor && anchorSrc) next[f] = anchor[f] + (src[f] - anchorSrc[f])
        continue
      }
      if (CONTENT_FIELDS.has(f)) (next.content as Record<string, unknown>)[f] = src.content[f as keyof typeof src.content]
      else (next as Record<string, unknown>)[f] = src[f as keyof typeof src]
    }
    return next
  })

  const placed = new Map(nodes.map((n) => [n.id, n] as const))
  edges = edges.map((e) => {
    if (!e.ref) return e
    const m = master(e.ref.bucketId)
    const src = m?.edges.find((x) => x.id === e.ref!.edgeId)
    if (!m || !src) {
      issues.push({ kind: 'ref_missing', message: 'The shared connector this one is linked to is no longer there. It keeps its last route.' })
      return e
    }
    const own = new Set(e.overrides ?? [])
    const next: Edge = { ...e }
    // A route's bend points are positions, so they move with the item's root as the steps do.
    const from = placed.get(e.source)
    let dx = 0
    let dy = 0
    if (from && isInline(from) && from.ref?.anchorId) {
      const a = placed.get(from.ref.anchorId)
      const aSrc = a && isInline(a) && a.ref ? m.nodes.find((x) => x.id === a.ref!.nodeId) : undefined
      if (a && aSrc) {
        dx = a.x - aSrc.x
        dy = a.y - aSrc.y
      }
    }
    for (const f of INHERITED_EDGE_FIELDS) {
      if (own.has(f)) continue
      if (f === 'via') next.via = src.via?.map((p) => ({ x: p.x + dx, y: p.y + dy }))
      else (next as Record<string, unknown>)[f] = src[f]
    }
    return next
  })

  return { ...doc, nodes, edges }
}

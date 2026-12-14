import { itemMembers } from './links.ts'
import type { Point } from './geometry.ts'
import { INHERITED_EDGE_FIELDS, INHERITED_NODE_FIELDS, type DocEdgeT, type DocNodeT, type RoadmapDocT } from './schema.ts'

const isInline = (n: DocNodeT): n is DocNodeT => n.source === 'inline'
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const LAYOUT_NODE = ['x', 'y', 'w', 'h'] as const
const LAYOUT_EDGE = ['sourceHandle', 'targetHandle', 'via', 'viaAuto'] as const

const CONTENT = new Set(['title', 'details', 'links', 'checkedOn', 'condition', 'deadline', 'conditionText'])
/** The value of an inheritable field of a step, wherever it is kept. */
export const nodeField = (n: DocNodeT, f: string): unknown => (CONTENT.has(f) ? (n.content as Record<string, unknown>)[f] : (n as Record<string, unknown>)[f])

/** Where each imported step goes: the root where the author drops it, the rest at the master's offsets from the root. */
export type ImportResult = {
  /** The new steps, placed. */
  nodes: DocNodeT[]
  /** The connectors between them. */
  edges: DocEdgeT[]
  /** The id of the step the item is anchored at. */
  rootId: string
}

/** What `importItem` needs: which item to import, from which bucket, and where. */
export type ImportArgs = {
  /** The bucket the item is in. */
  bucketId: string
  /** The bucket's published document. */
  master: RoadmapDocT
  /** The item's id in the bucket. */
  itemId: string
  /** Where the author drops it: the root's top left corner. */
  at: Point
  /** The group to put it in, if any. */
  parentId?: string
  /** Makes an id no node of the roadmap has yet. */
  newId: () => string
}

/** A step (`node`) or a connector (`edge`), by id. */
export type LinkTarget =
  | {
      /** A step's id. */
      node: string
    }
  | {
      /** A connector's id. */
      edge: string
    }

/**
 * Imports an item from a bucket: one step in the roadmap for every member of the item, each linked to its master, and one connector for every connector
 * between members, linked the same way. `master` is the bucket's document with its own links read (`resolveRefs`), so the copies start with current values.
 * Nothing is overridden yet. The root is placed at `at` inside `parentId` (if any); the other steps keep their places relative to the root.
 */
export function importItem(args: ImportArgs): ImportResult | null {
  const { bucketId, master, itemId, at, parentId, newId } = args
  const item = master.items?.find((i) => i.id === itemId)
  const root = item && master.nodes.find((n) => n.id === item.rootId)
  if (!item || !root || !isInline(root)) return null
  const rootId = newId()
  const ids = new Map<string, string>([[item.rootId, rootId]])
  const members = itemMembers(master, item.rootId, item.memberIds).filter((id) => master.nodes.some((n) => n.id === id && isInline(n)))
  for (const id of members) if (!ids.has(id)) ids.set(id, `${rootId}/${id}`)
  const nodes: DocNodeT[] = members.map((id) => {
    const m = master.nodes.find((n) => n.id === id) as DocNodeT
    const isRoot = id === item.rootId
    const owner = m.parentId ? ids.get(m.parentId) : undefined
    return {
      ...m,
      id: ids.get(id)!,
      x: isRoot ? at.x : at.x + (m.x - root.x),
      y: isRoot ? at.y : at.y + (m.y - root.y),
      parentId: isRoot ? parentId : (owner ?? rootId),
      stageId: undefined,
      ref: isRoot ? { bucketId, nodeId: id } : { bucketId, nodeId: id, anchorId: rootId },
      overrides: [],
    }
  })
  const edges: DocEdgeT[] = master.edges
    .filter((e) => ids.has(e.source) && ids.has(e.target))
    .map((e) => ({ ...e, id: `${rootId}/${e.id}`, source: ids.get(e.source)!, target: ids.get(e.target)!, via: e.via?.map((p) => ({ x: p.x + at.x - root.x, y: p.y + at.y - root.y })), ref: { bucketId, edgeId: e.id }, overrides: [] }))
  return { nodes, edges, rootId }
}

/** The steps of an imported item in a roadmap: its root and the steps linked to it. */
const itemOf = (doc: RoadmapDocT, anchorId: string) => doc.nodes.filter((n): n is DocNodeT => isInline(n) && (n.id === anchorId || n.ref?.anchorId === anchorId))

/** The root of the item a step belongs to (the step itself when it is the root or is on its own). */
export const anchorOf = (n: DocNodeT): string => n.ref?.anchorId ?? n.id

const addAll = (own: string[] | undefined, fields: readonly string[]) => [...new Set([...(own ?? []), ...fields])]

/**
 * After an edit, marks as overridden every inherited field that the edit changed on a linked step or connector, so the change is the roadmap's own and
 * is not lost the next time the master is read. Moving or resizing a step of an imported item makes the whole item's layout the roadmap's own first, so an
 * item is never half master and half local. `prev` and `next` are both documents whose links have been read (`resolveRefs`).
 */
export function trackOverrides(prev: RoadmapDocT, next: RoadmapDocT): RoadmapDocT {
  const before = new Map(prev.nodes.map((n) => [n.id, n] as const))
  const beforeEdges = new Map(prev.edges.map((e) => [e.id, e] as const))
  const ownLayoutOf = new Set<string>()
  // How far each imported item's root was moved by this edit: the steps of the item move with it, and that is not a change of the item's layout.
  const moved = new Map<string, { dx: number; dy: number }>()
  for (const n of next.nodes) {
    const p = before.get(n.id)
    if (isInline(n) && n.ref && !n.ref.anchorId && p && isInline(p)) moved.set(n.id, { dx: n.x - p.x, dy: n.y - p.y })
  }
  const nodes = next.nodes.map((n) => {
    const p = before.get(n.id)
    if (!isInline(n) || !n.ref || !p || !isInline(p)) return n
    const isRoot = n.ref.anchorId === undefined
    const d = (isRoot ? undefined : moved.get(n.ref.anchorId!)) ?? { dx: 0, dy: 0 }
    const changed = INHERITED_NODE_FIELDS.filter((f) => {
      // The root's own place is always the roadmap's, so moving it overrides nothing. The other steps only changed their place if they moved differently from it.
      if (isRoot && (f === 'x' || f === 'y')) return false
      if (f === 'x') return n.x - p.x !== d.dx
      if (f === 'y') return n.y - p.y !== d.dy
      return !same(nodeField(p, f), nodeField(n, f))
    })
    if (!changed.length) return n
    if (changed.some((f) => (LAYOUT_NODE as readonly string[]).includes(f))) ownLayoutOf.add(anchorOf(n))
    return { ...n, overrides: addAll(n.overrides, changed) }
  })
  const edges = next.edges.map((e) => {
    const p = beforeEdges.get(e.id)
    if (!e.ref || !p) return e
    const changed = INHERITED_EDGE_FIELDS.filter((f) => !same(p[f], e[f]))
    return changed.length ? { ...e, overrides: addAll(e.overrides, changed) } : e
  })
  let out: RoadmapDocT = { ...next, nodes, edges }
  for (const anchorId of ownLayoutOf) out = ownLayout(out, anchorId)
  return out
}

/** Makes the arrangement of an imported item the roadmap's own: the positions, sizes and routes it has now are kept, whatever the master does. */
export function ownLayout(doc: RoadmapDocT, anchorId: string): RoadmapDocT {
  const members = new Set(itemOf(doc, anchorId).map((n) => n.id))
  return {
    ...doc,
    nodes: doc.nodes.map((n) => (isInline(n) && members.has(n.id) && n.ref ? { ...n, overrides: addAll(n.overrides, LAYOUT_NODE) } : n)),
    edges: doc.edges.map((e) => (e.ref && members.has(e.source) && members.has(e.target) ? { ...e, overrides: addAll(e.overrides, LAYOUT_EDGE) } : e)),
  }
}

/** Takes a field back from the master: it is no longer overridden, and is read from the master the next time the document is read. */
export function resetField(doc: RoadmapDocT, target: LinkTarget, field: string): RoadmapDocT {
  return 'node' in target
    ? { ...doc, nodes: doc.nodes.map((n) => (isInline(n) && n.id === target.node && n.overrides ? { ...n, overrides: n.overrides.filter((f) => f !== field) } : n)) }
    : { ...doc, edges: doc.edges.map((e) => (e.id === target.edge && e.overrides ? { ...e, overrides: e.overrides.filter((f) => f !== field) } : e)) }
}

/** Takes every field of a step or connector back from its master. */
export function resetAll(doc: RoadmapDocT, target: LinkTarget): RoadmapDocT {
  return 'node' in target
    ? { ...doc, nodes: doc.nodes.map((n) => (isInline(n) && n.id === target.node && n.ref ? { ...n, overrides: [] } : n)) }
    : { ...doc, edges: doc.edges.map((e) => (e.id === target.edge && e.ref ? { ...e, overrides: [] } : e)) }
}

/**
 * Cuts the link of one step and keeps its values. If the step is the root of an imported item, the rest of the item is cut with it, since its steps only
 * made sense next to the root. Connectors between cut steps are cut too. `resolved` is the document with its links read, so the values kept are the current ones.
 */
export function detach(doc: RoadmapDocT, resolved: RoadmapDocT, nodeId: string): RoadmapDocT {
  const node = doc.nodes.find((n) => n.id === nodeId)
  if (!node || !isInline(node) || !node.ref) return doc
  const cut = new Set(node.ref.anchorId ? [nodeId] : itemOf(doc, nodeId).map((n) => n.id))
  const values = new Map(resolved.nodes.map((n) => [n.id, n] as const))
  const valuesE = new Map(resolved.edges.map((e) => [e.id, e] as const))
  const strip = <T extends { ref?: unknown; overrides?: string[] }>(x: T): T => {
    const { ref: _ref, overrides: _own, ...rest } = x
    return rest as T
  }
  return {
    ...doc,
    nodes: doc.nodes.map((n) => (cut.has(n.id) && isInline(n) ? strip(((values.get(n.id) as DocNodeT | undefined) ?? n) as DocNodeT) : n)),
    edges: doc.edges.map((e) => (e.ref && cut.has(e.source) && cut.has(e.target) ? strip(valuesE.get(e.id) ?? e) : e)),
  }
}

/** Removes a step of an imported item from this roadmap so it does not come back when the item is read again. */
export function hideMember(doc: RoadmapDocT, nodeId: string): RoadmapDocT {
  const n = doc.nodes.find((x) => x.id === nodeId)
  if (!n || !isInline(n) || !n.ref?.anchorId) return doc
  return {
    ...doc,
    hiddenRefs: [...new Set([...(doc.hiddenRefs ?? []), nodeId])],
    nodes: doc.nodes.filter((x) => x.id !== nodeId),
    edges: doc.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
  }
}

/** The fields of a step that are the roadmap's own, for showing "overridden" badges. */
export const overriddenFields = (n: Pick<DocNodeT, 'overrides'> | undefined): string[] => n?.overrides ?? []

/**
 * Makes an item out of the steps selected in a bucket. The root is the selected step that is not inside another selected step (the first one, if there
 * are several); the members are the selected steps and everything inside them. Returns null when nothing usable is selected.
 */
export function itemFromSelection(doc: RoadmapDocT, selected: string[], name: string, newId: () => string): NonNullable<RoadmapDocT['items']>[number] | null {
  const ids = new Set(selected)
  const picked = doc.nodes.filter((n) => ids.has(n.id))
  if (!picked.length) return null
  const insideSelected = (n: DocNodeT) => {
    let parent = n.parentId
    for (let i = 0; parent && i < 50; i++) {
      if (ids.has(parent)) return true
      parent = doc.nodes.find((x) => x.id === parent)?.parentId
    }
    return false
  }
  const root = picked.find((n) => !insideSelected(n)) ?? picked[0]!
  const members = [...new Set(picked.flatMap((n) => itemMembers(doc, n.id)))]
  const title = isInline(root) ? root.content.title.trim() : ''
  return { id: newId(), name: name.trim() || title || 'Item', rootId: root.id, ...(picked.length > 1 ? { memberIds: members } : {}) }
}

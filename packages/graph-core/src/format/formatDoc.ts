import type { RoadmapDocT } from '../schema.ts'
import type { Registry } from '../render/types.ts'
import { docToFlow, flowToDoc, type LayoutSettings } from './convert/index.ts'
import { arrangeFlow, placeFlow, settleFlow } from './arrange/index.ts'

/**
 * `full` is the editor's Format button: every step on the route is laid out again. `place` keeps the layout and fits in the given steps (just added, or
 * grown), as dropping them in the editor would.
 */
export type FormatMode =
  | {
      /** Lay out the whole roadmap again. */
      mode: 'full'
    }
  | {
      /** Place only the steps in `ids`, leaving the rest where they are. */
      mode: 'place'
      /** The steps to place. */
      ids: string[]
    }

/**
 * Lays out a roadmap document the way the editor does, for code that has no editor, such as the server building or revising a draft. Text is measured
 * with whatever `setTextMeasurer` registered, or else the built-in estimate, so widths can differ a little from the browser's; the editor fits steps to
 * their text again when the draft is opened. The roadmap's own toolbar choices (spacing, shrinking) are used and kept.
 */
export function formatDoc(doc: RoadmapDocT, registry: Registry, how: FormatMode): RoadmapDocT {
  const settings: LayoutSettings = { density: doc.density, tidy: doc.tidy, spread: doc.spread, shrinkGroups: doc.shrinkGroups, snap: doc.snap, items: doc.items, hiddenRefs: doc.hiddenRefs }
  const flow = docToFlow(doc, registry)
  let out: { nodes: typeof flow.nodes; edges: typeof flow.edges }
  if (how.mode === 'full') {
    const format = { shrinkNodes: doc.tidy ?? true, spread: doc.spread ?? true, shrinkGroups: doc.shrinkGroups ?? true }
    const arranged = arrangeFlow(flow.nodes, flow.edges, doc.rootNodeId, doc.density ?? 'balanced', format, registry)
    if (!arranged) return doc
    out = settleFlow(arranged.nodes, arranged.edges, registry, arranged.settleIds)
  } else {
    const known = new Set(flow.nodes.map((n) => n.id))
    const ids = how.ids.filter((id) => known.has(id))
    out = placeFlow(flow.nodes, flow.edges, registry, ids)
  }
  return flowToDoc(out.nodes, out.edges, doc, settings)
}

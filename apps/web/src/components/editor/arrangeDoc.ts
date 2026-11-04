import type { BlockInput, Registry, RoadmapDocT } from '@ecm/graph-core'
import { arrangeFlow, settleFlow } from './arrange'
import { docToFlow, flowToDoc, relayoutShared } from './convert'

/**
 * Arranges a whole roadmap document the way the editor's auto-arrange does, using the settings stored in the document itself: its spacing preset and
 * whether it tidies. Meant for the server, when a shared block changes and every roadmap that places it has to be laid out again with no one at an
 * editor. It has no browser in it: the same pure functions the editor runs, one after another. The document's own settings are kept as they were.
 */
export function arrangeDoc(doc: RoadmapDocT, registry: Registry, blocks: Map<string, BlockInput>): RoadmapDocT {
  const density = doc.density ?? 'balanced'
  const tidy = !!doc.tidy
  const flow = docToFlow(doc, registry, blocks)
  const arranged = arrangeFlow(flow.nodes, flow.edges, doc.rootNodeId, density, tidy, registry)
  const topLevel = flow.nodes.filter((n) => n.data.kind === 'step' && !n.parentId).map((n) => n.id)
  const first = settleFlow(arranged?.nodes ?? flow.nodes, arranged?.edges ?? flow.edges, registry, arranged?.settleIds ?? topLevel)
  // The shared blocks are laid out once more for the arranged canvas, and everything is settled again around them.
  const shared = relayoutShared(first.nodes, first.edges, blocks, density, registry, tidy)
  const last = settleFlow(shared.nodes, shared.edges, registry)
  return flowToDoc(last.nodes, last.edges, doc, { density: doc.density, tidy: doc.tidy, snap: doc.snap })
}

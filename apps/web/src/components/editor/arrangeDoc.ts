import type { BlockInput, Registry, RoadmapDocT } from '@ecm/graph-core'
import { docToFlow, flowToDoc } from './convert'

/**
 * Brings the size of each placed shared block in a roadmap document up to date with the block, and moves nothing else: every step, group and
 * stage keeps its place, and a block keeps its top-left corner. Meant for the server, when a shared block changes. Rearranging the roadmap around
 * a block that grew is left to the author, who is told in the editor when the block now overlaps something. The document's own settings are kept.
 */
export function resizeSharedBlocks(doc: RoadmapDocT, registry: Registry, blocks: Map<string, BlockInput>): RoadmapDocT {
  const flow = docToFlow(doc, registry, blocks)
  return flowToDoc(flow.nodes, flow.edges, doc, { density: doc.density, tidy: doc.tidy, spread: doc.spread, shrinkGroups: doc.shrinkGroups, snap: doc.snap })
}

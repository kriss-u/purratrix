import { type NodeSpec } from '../render'
import { type RoadmapDocT } from '../schema'
import { splitSharedGroups } from './split'

/** Space kept between a shared group's border and the steps inside it, and the room above them for the group's title. */
export const BLOCK_PAD = 24

export const BLOCK_HEADER = 40

/**
 * A shared block as the compiler needs it: its title and its newest published graph, with the step the route enters at and the one it leaves from.
 */
export type BlockInput = {
  id: string
  title: string
  doc: RoadmapDocT
  entryNodeId: string
  exitNodeId: string
  /** The node types' looks, needed to fit the block's steps to their text when the roadmap tidies. */
  specs?: Record<string, NodeSpec>
}

export type BlockIssue = { kind: string; nodeId?: string; message: string }

export type StepBox = { x: number; y: number; w: number; h: number }

/** A group that `splitSharedGroups` turned into a block: its title and the block's own document, with the steps the route enters and leaves by. */
export type SplitGroup = { groupId: string; title: string; doc: RoadmapDocT; entryNodeId: string; exitNodeId: string }

import type { RoadmapDocT } from '../../schema.ts'
import type { Density } from '../../density.ts'
import type { LeadLineT, NodeContentT, NodeRefT } from '../../schema.ts'
import type { Registry } from '../../render/types.ts'

export type StepData = {
  kind: 'step'
  typeKey: string
  content: NodeContentT
  anytime: boolean
  w: number
  h: number
  flag?: boolean
  /** What is wrong with the step, shown in place of the default message when flagged. */
  flagText?: string
  /** The bucket step this one is an instance of, and which of its fields are its own. See `NodeRef`. */
  ref?: NodeRefT
  overrides?: string[]
  /** The start and end lines on this step, set when publishing. */
  startLine?: LeadLineT
  endLine?: LeadLineT
  /** On: the step is as wide as its title needs, and a group hugs its steps. Resizing by hand turns it off. */
  autoFit?: boolean
  /** Only while a step is dragged over this group: the group it would join. Drawn as feedback, never saved. */
  dropTarget?: boolean
  /** For a labeled group: how many lines its label took when its steps were last laid out. Not saved. A change pushes the steps below it. */
  labelLines?: number
  /** True while a group's title is being typed: the group keeps room for it at the top even before there are any letters. Not saved. */
  editingLabel?: boolean
  /** Where a group's title starts, from the group's top left. See the document field of the same name. */
  titlePos?: { x: number; y: number }
}

export type StageSide = 'top' | 'right' | 'bottom' | 'left'

/** A stage divider. `h` is the bar's length whichever way it runs; `labelSide` is empty for the default (below a vertical bar, left of a horizontal one). */
export type StageData = { kind: 'stage'; label: string; h: number; orientation?: 'vertical' | 'horizontal'; labelSide?: StageSide; connectorId?: string; at?: number; /** The bar is turned to cross its connector whichever way the connector runs there. Set by auto-arrange; turning the stage by hand switches it off. */ autoOrient?: boolean }

/**
 * A step, group or stage as the editor's canvas holds it: the fields Format reads and writes, and no more. React Flow's own node type has these and more, so the
 * editor passes its nodes in as they are and gets back nodes it can hand to React Flow, while the server, which has no React Flow, can use the same code.
 */
export type FlowNode = {
  id: string
  position: { x: number; y: number }
  data: StepData | StageData
  parentId?: string
  type?: string
  width?: number
  height?: number
  zIndex?: number
}

/** `glue` is only set while a stage is being dragged near the connector: the spot it would attach to, drawn as feedback. */
export type EdgeData = {
  connectorKey: string
  via?: { x: number; y: number }[]
  /** The bend points were worked out by the editor to go around steps (they are saved, but worked out again when steps move). */
  viaAuto?: boolean
  glue?: { x: number; y: number }
  /** Set when the author picked the connection points by hand (connecting or reconnecting). Such a connector keeps them instead of switching to the side facing the other step. Not saved. */
  pinned?: boolean
  /** The bucket connector this one is an instance of, and which of its fields are its own. */
  ref?: { bucketId: string; edgeId: string }
  overrides?: string[]
}

/** A connector as the editor's canvas holds it, structurally a React Flow edge. See `FlowNode`. */
export type FlowEdge = {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
  type?: string
  data?: EdgeData
}

/** The toolbar choices saved with a roadmap. A choice that was never made is left out, so a roadmap nobody touched stays as it was. */
export type LayoutSettings = { density?: Density; tidy?: boolean; spread?: boolean; shrinkGroups?: boolean; snap?: boolean; items?: RoadmapDocT['items']; hiddenRefs?: string[] }

export const CONTAINER_TYPES = ['group_box', 'subroadmap_group']

/**
 * Registry types that are drawn on a step from one of its fields, not placed as nodes of their own.
 * Condition is the pill from a step's "Condition text", and Deadline the chip from its "Deadline" date. They stay in the registry so the legend and renderer can style them.
 */
export const OVERLAY_TYPES = ['condition', 'deadline']

/**
 * Returns the width and height a newly added node of this type starts with.
 */
/** The narrowest a step shrinks to when it fits itself to its title. */
export const MIN_FIT_W = 60

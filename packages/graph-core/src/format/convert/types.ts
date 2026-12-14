import type { RoadmapDocT } from '../../schema.ts'
import type { Density } from '../../density.ts'
import type { LeadLineT, NodeContentT, NodeRefT } from '../../schema.ts'
import type { Registry } from '../../render/types.ts'
import type { Pt } from '../layout/types.ts'

/** What the canvas holds for a step, group or note: its document fields, plus a few the editor sets while working that are never saved. */
export type StepData = {
  /** Tells a step from a stage (`StageData`). */
  kind: 'step'
  /** The key of its node type in the registry. */
  typeKey: string
  /** Its title, details, links, condition and deadline, as the document holds them. */
  content: NodeContentT
  /** Whether an editor confirmed it stands alone, off the route, on purpose. */
  anytime: boolean
  /** Width, in pixels. */
  w: number
  /** Height, in pixels. */
  h: number
  /** Whether the editor flags the step as needing attention (off the route, say). */
  flag?: boolean
  /** What is wrong with the step, shown in place of the default message when flagged. */
  flagText?: string
  /** The bucket step this one is an instance of, and which of its fields are its own. See `NodeRef`. */
  ref?: NodeRefT
  /** The fields of a linked step that are its own rather than the bucket's (see `INHERITED_NODE_FIELDS`). */
  overrides?: string[]
  /** The start line on this step, set when publishing. */
  startLine?: LeadLineT
  /** The end line on this step, set when publishing. */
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
  titlePos?: Pt
}

/** A side of a box: where a stage's label goes, or where a connector attaches. */
export type StageSide = 'top' | 'right' | 'bottom' | 'left'

/** A stage divider. `h` is the bar's length whichever way it runs; `labelSide` is empty for the default (below a vertical bar, left of a horizontal one). */
export type StageData = {
  /** Tells a stage from a step (`StepData`). */
  kind: 'stage'
  /** The stage's name, as drawn. */
  label: string
  /** The bar's length, in pixels, whichever way it runs. */
  h: number
  /** Whether the bar runs up and down (`vertical`) or side to side. */
  orientation?: 'vertical' | 'horizontal'
  /** Which end of the bar the label sits at. Empty for the default: below a vertical bar, left of a horizontal one. */
  labelSide?: StageSide
  /** The connector (or start or end line) the stage sits on. */
  connectorId?: string
  /** How far along `connectorId` the stage sits, from 0 at the source to 1 at the target. */
  at?: number
  /** The bar is turned to cross its connector whichever way the connector runs there. Set by auto-arrange; turning the stage by hand switches it off. */
  autoOrient?: boolean
}

/**
 * A step, group or stage as the editor's canvas holds it: the fields Format reads and writes, and no more. React Flow's own node type has these and more, so the
 * editor passes its nodes in as they are and gets back nodes it can hand to React Flow, while the server, which has no React Flow, can use the same code.
 */
export type FlowNode = {
  /** The node's id in the document. */
  id: string
  /** Its top left corner, relative to its parent group if it has one, else to the canvas. */
  position: Pt
  /** What it is: a step (with groups and notes) or a stage. */
  data: StepData | StageData
  /** The group or container it sits in. */
  parentId?: string
  /** The React Flow node type that draws it (`step`, `group`, `stage`). */
  type?: string
  /** Its measured width, when React Flow has measured it. */
  width?: number
  /** Its measured height, when React Flow has measured it. */
  height?: number
  /** Its stacking order on the canvas: groups sit under their steps. */
  zIndex?: number
}

/** `glue` is only set while a stage is being dragged near the connector: the spot it would attach to, drawn as feedback. */
export type EdgeData = {
  /** The key of its connector type in the registry. */
  connectorKey: string
  /** The corners it passes through, in canvas pixels. */
  via?: Pt[]
  /** The bend points were worked out by the editor to go around steps (they are saved, but worked out again when steps move). */
  viaAuto?: boolean
  /** Only while a stage is dragged near this connector: the spot it would attach to. */
  glue?: Pt
  /** Set when the author picked the connection points by hand (connecting or reconnecting). Such a connector keeps them instead of switching to the side facing the other step. Not saved. */
  pinned?: boolean
  /** The bucket connector this one is an instance of, and which of its fields are its own. */
  ref?: EdgeRef
  /** The fields of a linked connector that are its own rather than the bucket's. */
  overrides?: string[]
}

/** Which bucket connector a linked connector is an instance of. */
export type EdgeRef = {
  /** The bucket it comes from. */
  bucketId: string
  /** The connector's id in that bucket. */
  edgeId: string
}

/** A connector as the editor's canvas holds it, structurally a React Flow edge. See `FlowNode`. */
export type FlowEdge = {
  /** The edge's id in the document. */
  id: string
  /** The id of the node it leaves from. */
  source: string
  /** The id of the node it goes to. */
  target: string
  /** The handle (side) of the source it leaves from, such as `right`. */
  sourceHandle?: string | null
  /** The handle (side) of the target it arrives at. */
  targetHandle?: string | null
  /** The React Flow edge type that draws it. */
  type?: string
  /** Its connector type, corners and link, as the document holds them. */
  data?: EdgeData
}

/** The canvas's nodes and connectors together: what Format reads and returns. */
export type FlowGraph = {
  /** Steps, groups and stages. */
  nodes: FlowNode[]
  /** Connectors. */
  edges: FlowEdge[]
}

/** The toolbar choices saved with a roadmap. A choice that was never made is left out, so a roadmap nobody touched stays as it was. */
export type LayoutSettings = {
  /** How much room Format leaves (see `DENSITIES`). */
  density?: Density
  /** Whether Format shrinks steps to fit their text. */
  tidy?: boolean
  /** Whether Format spreads a group's steps out evenly. */
  spread?: boolean
  /** Whether Format shrinks groups to hug their steps. */
  shrinkGroups?: boolean
  /** Whether dragging snaps to the grid. */
  snap?: boolean
  /** How the editor arranges the steps inside groups (see the document field). */
  items?: RoadmapDocT['items']
  /** Linked bucket steps an editor chose not to show on this roadmap, by id. */
  hiddenRefs?: string[]
}

/** The node types that hold other nodes: task groups and linked sub-roadmaps. */
export const CONTAINER_TYPES = ['group_box', 'subroadmap_group']

/**
 * Registry types that are drawn on a step from one of its fields, not placed as nodes of their own.
 * Condition is the pill from a step's "Condition text", and Deadline the chip from its "Deadline" date. They stay in the registry so the legend and renderer can style them.
 */
export const OVERLAY_TYPES = ['condition', 'deadline']

/** The narrowest a step shrinks to when it fits itself to its title. */
export const MIN_FIT_W = 60

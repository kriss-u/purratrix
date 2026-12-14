import type { DeadlineTypeSpecT, PeriodSpecT } from '../terms.ts'
import type { Attributes } from '../conditions.ts'

/** A node type from the registry: how steps of this type are drawn, and what they mean to a reader. Admins edit these under Node types. */
export type NodeSpec = {
  /** The type's key, which documents store as a node's `typeKey`. Never changes once made. */
  key: string
  /** Its name in the legend and the editor's palette. */
  name: string
  /** The outline drawn: `rounded_box`, `pill`, `group`, `container` and the others the renderer knows. */
  shape: string
  /** The fill colour, as a CSS colour. */
  fill: string
  /** The border colour, as a CSS colour. */
  border: string
  /** The border width, in pixels. */
  borderWidth: number
  /** The corner radius, in pixels. */
  radius: number
  /** The title's colour, as a CSS colour. */
  text: string
  /** The title's font weight, such as 600. */
  weight: number
  /** The name of the icon drawn before the title, if any. */
  icon: string | null
  /** What a step of this type means to a reader, shown in the legend. */
  meaning: string
  /** Which legend group the type is listed under (one of `NODE_GROUPS`). Condition and deadline have none: they are marks on a step. */
  group?: NodeGroupKey
  /** Where the type sits within its legend group; lower comes first. */
  order?: number
  /** When an editor last changed the type in the admin. Set, it stops the seed from overwriting the editor's changes. */
  editedAt?: string
  /** The key that picks this node type from the keyboard, after the node leader key. Kept beside the spec, not in it. */
  keyboardShortcut?: string | null
}

/**
 * The groups the legend (and the admin's node type list) sorts step types into, in the order they are shown. Readers found one flat list hard to follow,
 * so the main route comes first, then the tasks that hang off a step, then notes and goals, then the boxes that hold other steps.
 */
export const NODE_GROUPS: readonly NodeGroup[] = [
  { key: 'main_route', name: 'Main route' },
  { key: 'tasks', name: 'Tasks under a step' },
  { key: 'notes', name: 'Notes and goals' },
  { key: 'grouping', name: 'Grouping' },
]

/** A legend group's key. */
export type NodeGroupKey = 'main_route' | 'tasks' | 'notes' | 'grouping'

/** A group of node types in the legend. */
export type NodeGroup = {
  /** The group's key, which node types name in their `group`. */
  key: NodeGroupKey
  /** The group's heading in the legend. */
  name: string
}

/** Node types by key, as `Registry.nodes` holds them. */
export type NodeSpecs = Record<string, NodeSpec>

/** A connector type from the registry: how connectors of this type are drawn, and what they mean to a reader. */
export type ConnectorSpec = {
  /** The type's key, which documents store as an edge's `connectorKey`. Never changes once made. */
  key: string
  /** Its name in the legend and the editor. */
  name: string
  /** The line colour, as a CSS colour. */
  color: string
  /** The line width, in pixels. */
  width: number
  /** The SVG dash pattern, such as `2 6`, or null for a solid line. */
  dash: string | null
  /** What the connector means to a reader, shown in the legend. */
  meaning?: string
  /** The key that picks this kind of line from the keyboard, after the line leader key. Kept beside the spec, not in it. */
  keyboardShortcut?: string | null
}

/** The site's configuration that drawing and compiling need: node and connector types, and the keys documents refer to. The API serves it. */
export type Registry = {
  /** The node types, by key. */
  nodes: Record<string, NodeSpec>
  /** The connector types, by key. */
  connectors: Record<string, ConnectorSpec>
  /** The kinds of deadline steps can follow, by key. When each falls is up to the roadmap's schedule. */
  deadlineTypes?: Record<string, DeadlineTypeSpecT>
  /** The periods a term can be in (Fall, Q1...), by key, for naming terms. */
  periods?: Record<string, PeriodSpecT>
  /** The attributes step conditions can depend on, by key (see conditions.ts). */
  attributes?: Attributes
}

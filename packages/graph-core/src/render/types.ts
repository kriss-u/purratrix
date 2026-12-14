import type { DeadlineTypeSpecT, PeriodSpecT } from '../terms.ts'
import type { Attributes } from '../conditions.ts'

export type NodeSpec = {
  key: string
  name: string
  shape: string
  fill: string
  border: string
  borderWidth: number
  radius: number
  text: string
  weight: number
  icon: string | null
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
export const NODE_GROUPS = [
  { key: 'main_route', name: 'Main route' },
  { key: 'tasks', name: 'Tasks under a step' },
  { key: 'notes', name: 'Notes and goals' },
  { key: 'grouping', name: 'Grouping' },
] as const

export type NodeGroupKey = (typeof NODE_GROUPS)[number]['key']

export type ConnectorSpec = {
  key: string
  name: string
  color: string
  width: number
  dash: string | null
  /** What the connector means to a reader, shown in the legend. */
  meaning?: string
  /** The key that picks this kind of line from the keyboard, after the line leader key. Kept beside the spec, not in it. */
  keyboardShortcut?: string | null
}

export type Registry = {
  nodes: Record<string, NodeSpec>
  connectors: Record<string, ConnectorSpec>
  /** The kinds of deadline steps can follow, by key. When each falls is up to the roadmap's schedule. */
  deadlineTypes?: Record<string, DeadlineTypeSpecT>
  /** The periods a term can be in (Fall, Q1...), by key, for naming terms. */
  periods?: Record<string, PeriodSpecT>
  /** The attributes step conditions can depend on, by key (see conditions.ts). */
  attributes?: Attributes
}

import type { DeadlineTypeSpecT, DegreeLevelSpecT } from '../terms'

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
  /** The key that picks this node type from the keyboard, after the node leader key. Kept beside the spec, not in it. */
  keyboardShortcut?: string | null
}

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
  /** The kinds of deadline and when each falls in each season. */
  deadlineTypes?: Record<string, DeadlineTypeSpecT>
  /** The degree levels a roadmap can be for. */
  degreeLevels?: Record<string, DegreeLevelSpecT>
}

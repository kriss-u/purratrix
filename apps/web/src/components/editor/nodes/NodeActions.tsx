import { createContext, useContext } from 'react'
import type { LineKind } from '../editorTypes'
import type { LineRef, LineSpec } from '../inspector/types'
import type { Point } from '@purratrix/graph-core'

/** What the nodes can ask the editor to do: rename a step's title, or a stage's label. */
export type NodeActions = {
  /** Renames a step. */
  rename: (id: string, title: string) => void
  /** Renames a stage. */
  renameStage: (id: string, label: string) => void
  /** Sets a step's box, in canvas coordinates. The opposite corner stays put and the steps inside a group stay where they are. */
  resizeNode: (id: string, box: { x: number; y: number; w: number; h: number; fit?: boolean }) => void
  /** Double clicking a group's border: the group gives back the room its steps and title do not need on that side. */
  reclaimGroup: (id: string, dir: 'n' | 's' | 'e' | 'w') => void
  /** A group's title is being edited (or not): while it is, the group keeps room for the title at its top. */
  labelEditing: (id: string, on: boolean) => void
  /** A title is being typed (or not): while it is, connectors are left alone, and the ones the typing affected are routed again when it ends. */
  typing: (on: boolean) => void
  /** Called when a resize ends, so the step can be moved off anything it now overlaps. */
  resizeEnd: (id: string) => void
  /** Drags one end of a stage divider to a point on the canvas. `n`/`s` are the top and bottom of a vertical bar, `w`/`e` the left and right of a horizontal one. */
  resizeStage: (id: string, end: 'n' | 's' | 'w' | 'e', point: Point) => void
  /** Sets how a step's start or end line leaves it: the side and the length. */
  setLine: (id: string, kind: LineKind, line: LineSpec) => void
  /** The start or end line that is selected by clicking it, if any. */
  selectedLine: LineRef | null
  /** Selects a start or end line. */
  selectLine: (id: string, kind: LineKind) => void
  /** Whether resizing snaps to the grid. */
  snap: boolean
}

const NodeActionsContext = createContext<NodeActions | null>(null)
/** Gives the nodes the editor's actions. */
export const NodeActionsProvider = NodeActionsContext.Provider

/** The editor's actions for nodes, or null when a node is drawn outside the editor. */
export const useNodeActions = () => useContext(NodeActionsContext)

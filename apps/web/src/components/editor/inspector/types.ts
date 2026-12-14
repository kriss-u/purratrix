/**
 * Types the inspector's panels share.
 *
 * @module
 */

import type { LineKind, Side } from '../editorTypes'

/** How a start or end line leaves its step. */
export type LineSpec = {
  /** The side of the step it leaves from. */
  side: Side
  /** How long it is, in pixels. */
  length: number
}

/** A start or end line, by the step it is on. */
export type LineRef = {
  /** The step's id. */
  id: string
  /** Which line. */
  kind: LineKind
}

/** The selected start or end line, with its shape. */
export type PickedLine = LineRef & {
  /** How it leaves its step. */
  line: LineSpec
}

/** A step that carries the route's start or end line. */
export type MarkedLine = {
  /** The step's id. */
  id: string
  /** How the line leaves it. */
  line: LineSpec
}

/** Where the route stands: whether it has steps, a start and an end, and which step carries each mark. */
export type RouteState = {
  /** Whether a step is marked as the start. */
  hasStart: boolean
  /** Whether a step is marked as the end. */
  hasEnd: boolean
  /** Whether there are any steps at all. */
  hasSteps: boolean
  /** The start, if one is marked. */
  start?: MarkedLine
  /** The end, if one is marked. */
  end?: MarkedLine
}

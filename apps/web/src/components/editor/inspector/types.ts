import type { LineKind, Side } from '../editorTypes'

/** How a start or end line leaves its step. */
export type LineSpec = { side: Side; length: number }

export type PickedLine = { id: string; kind: LineKind; line: LineSpec }

/** Where the route stands: whether it has steps, a start and an end, and which step carries each mark. */
export type RouteState = { hasStart: boolean; hasEnd: boolean; hasSteps: boolean; start?: { id: string; line: LineSpec }; end?: { id: string; line: LineSpec } }

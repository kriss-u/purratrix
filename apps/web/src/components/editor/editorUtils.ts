import type { Connection } from '@xyflow/react'
import { CONTAINER_TYPES, type FlowEdge } from './flow'

/** Whether a node type holds other steps (a group or a sub-roadmap). */
export const isGroupType = (typeKey: string): boolean => CONTAINER_TYPES.includes(typeKey)

/** True when the event came from a text field, where keys belong to the field. */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
}

/**
 * Whether a connector already joins the same two steps at the same two connection points. Several connectors may join the same pair
 * (for example a route and a dotted one) as long as they use different points, so only an exact copy is refused.
 */
export function sameLink(e: FlowEdge, c: Connection): boolean {
  return e.source === c.source && e.target === c.target && (e.sourceHandle ?? null) === (c.sourceHandle ?? null) && (e.targetHandle ?? null) === (c.targetHandle ?? null)
}

/** Marks a connector whose connection points the author chose, so they are not switched automatically. */
export function pinned(edge: FlowEdge): FlowEdge {
  return { ...edge, data: { ...edge.data!, pinned: true } }
}

/** Generates a short unique id for new nodes, stages and edges. */
export function newId(prefix: string): string {
  return `${prefix}${Math.random().toString(36).slice(2, 9)}`
}

/** Snaps a canvas coordinate to the 10px grid. */
export const snapTo10 = (v: number) => Math.round(v / 10) * 10

import { getSmoothStepPath, Position } from '@xyflow/react'
import { axisOfSide, orthogonalize, roundedPath, routedPolyline, sidePoint, type Side } from '@purratrix/graph-core'
import type { FlowNode } from '../convert'
import { keepClearOf } from './connectors'
import { absBox } from './geometry'
import type { Pt, Rect } from './types'

/** The side of a box that a point is nearest to, going by which way it lies from the box's centre. */
function nearestSide(b: Rect, p: Pt): Side {
  const dx = (p.x - (b.x + b.w / 2)) / (b.w / 2 || 1)
  const dy = (p.y - (b.y + b.h / 2)) / (b.h / 2 || 1)
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'bottom' : 'top'
}

/**
 * The path of a connector being drawn, from a connection point to the pointer (in canvas coordinates), worked out the way a finished connector is:
 * around the other steps, in horizontal and vertical runs with rounded corners. Over a step it ends on the connection point being hovered (`overSide`), or else that step's nearest side; elsewhere it ends at the
 * pointer, arriving on the side that faces where it came from. Null when the step it starts from is gone.
 */
export function previewPath(nodes: FlowNode[], fromId: string, fromSide: Side, pointer: Pt, overId: string | null, overSide?: Side | null): string | null {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const src = byId.get(fromId)
  if (!src) return null
  const a = absBox(src, byId)
  const from = sidePoint(a, fromSide)
  const over = overId && overId !== fromId ? byId.get(overId) : undefined
  let b: Rect
  let toSide: Side
  let to: Pt
  if (over && over.data.kind === 'step') {
    b = absBox(over, byId)
    toSide = overSide ?? nearestSide(b, pointer)
    to = sidePoint(b, toSide)
  } else {
    b = { x: pointer.x - 1, y: pointer.y - 1, w: 2, h: 2 }
    to = pointer
    const dx = pointer.x - from.x
    const dy = pointer.y - from.y
    toSide = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'left' : 'right') : dy > 0 ? 'top' : 'bottom'
  }
  const routed = routedPolyline(from, fromSide, to, toSide, a, b, keepClearOf(nodes, byId, fromId, over?.id ?? ''))
  if (routed) return roundedPath(orthogonalize(routed, axisOfSide(fromSide), axisOfSide(toSide)), 20)
  return getSmoothStepPath({ sourceX: from.x, sourceY: from.y, sourcePosition: fromSide as Position, targetX: to.x, targetY: to.y, targetPosition: toSide as Position, borderRadius: 20 })[0]
}

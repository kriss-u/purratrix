'use client'

import { BaseEdge, getSmoothStepPath, useReactFlow, type EdgeProps } from '@xyflow/react'
import { axisOfSide, defaultPolyline, orthogonalize, roundedPath, type Side } from '@purratrix/graph-core'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { FlowEdge, FlowNode } from './convert'

type Pt = { x: number; y: number }


const snap = (p: Pt): Pt => ({ x: Math.round(p.x / 10) * 10, y: Math.round(p.y / 10) * 10 })

/**
 * An orthogonal route connector. Any run can be dragged sideways: a horizontal one moves up and down, a vertical one moves left and right. A run
 * that touches a step keeps leaving it the same way and steps over a short way out, so even a straight connector can be moved.
 * Dragging snaps to the 10px grid; hold Alt to move freely.
 */
export function RouteEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, style, data, markerEnd }: EdgeProps<FlowEdge>) {
  const rf = useReactFlow<FlowNode, FlowEdge>()
  const from = { x: sourceX, y: sourceY }
  const to = { x: targetX, y: targetY }
  const via = data?.via ?? []
  // The bend points are kept on the connector, whether placed by hand or worked out around steps in the way (see autoRoute).
  // Always horizontal and vertical runs: a bend point that is out of line gets a corner.
  const pts = via.length ? orthogonalize([from, ...via, to], axisOfSide(sourcePosition as Side), axisOfSide(targetPosition as Side)) : defaultPolyline(from, sourcePosition as Side, to, targetPosition as Side)
  const path = via.length ? roundedPath(pts, 20) : getSmoothStepPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, borderRadius: 20 })[0]
  // The bend points as they would be saved: the inside of the polyline.
  const interior = pts.slice(1, -1)

  // Moving a segment by hand makes the bend points the author's own, so they are not worked out again.
  const setVia = (v: Pt[]) => rf.updateEdgeData(id, { via: v.length ? v : undefined, viaAuto: undefined })

  /**
   * Slides segment `i` (between pts[i] and pts[i+1]) sideways, carrying its two bend points with it.
   */
  /**
   * Moves the first run of a path sideways: it leaves its step as before, but a short way out it steps over to the new line and carries on from there.
   * `flat` is whether that run goes sideways (so it moves up or down), and `to` is where the pointer is. Returns the new bend points.
   */
  const shiftFirstRun = (path: Pt[], flat: boolean, to: Pt): Pt[] => {
    const p0 = path[0]!
    const p1 = path[1]!
    const STEP = 20
    const len = flat ? Math.abs(p1.x - p0.x) : Math.abs(p1.y - p0.y)
    const s = Math.min(STEP, len / 2) * (Math.sign(flat ? p1.x - p0.x : p1.y - p0.y) || 1)
    const inner = path.slice(1, -1)
    if (flat) {
      // Out along the row, over to the new row, along it to where the run ended (or to just before the other step).
      const first = { x: p0.x + s, y: to.y }
      return inner.length ? [first, { x: p1.x, y: to.y }, ...inner.slice(1)] : [first, { x: p1.x - s, y: to.y }]
    }
    const first = { x: to.x, y: p0.y + s }
    return inner.length ? [first, { x: to.x, y: p1.y }, ...inner.slice(1)] : [first, { x: to.x, y: p1.y - s }]
  }

  const dragSegment = (e: ReactPointerEvent, i: number, flat: boolean) => {
    e.stopPropagation()
    const base = interior
    const last = i === pts.length - 2
    const move = (ev: PointerEvent) => {
      const raw = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY })
      const p = ev.altKey ? raw : snap(raw)
      if (i === 0) return setVia(shiftFirstRun(pts, flat, p))
      // The last run is the first run of the path read backwards.
      if (last) return setVia(shiftFirstRun([...pts].reverse(), flat, p).reverse())
      // A run in the middle slides sideways, carrying its two bend points with it.
      setVia(base.map((q, k) => (k === i - 1 || k === i ? (flat ? { ...q, y: p.y } : { ...q, x: p.x }) : q)))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <g>
      <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} interactionWidth={20} />
      {data?.glue && <circle cx={data.glue.x} cy={data.glue.y} r={4.5} fill="#fff" stroke="#2563eb" strokeWidth={2} pointerEvents="none" />}
      {pts.slice(0, -1).map((a, i) => {
        const b = pts[i + 1]!
        const flat = Math.abs(a.y - b.y) < 0.5
        const upright = Math.abs(a.x - b.x) < 0.5
        // Any run that goes straight across or straight up can be dragged sideways. One that touches a step steps over a short way out.
        if (flat === upright || Math.hypot(b.x - a.x, b.y - a.y) < 12) return null
        return (
          <line
            key={i}
            className="nopan nodrag"
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke="transparent"
            strokeWidth={16}
            style={{ cursor: flat ? 'ns-resize' : 'ew-resize', pointerEvents: 'stroke' }}
            onPointerDown={(e) => dragSegment(e, i, flat)}
          />
        )
      })}
    </g>
  )
}

import { useReactFlow } from '@xyflow/react'
import { leadAnchor, leadRoom, minNodeHeight, tightNodeWidth, type Decorations, type Registry } from '@purratrix/graph-core'
import { CONTAINER_TYPES, type StepData } from '../flow'
import type { LineKind } from '../editorTypes'
import type { NodeActions } from './NodeActions'

/** A side or corner of a step, by compass point. */
export type Dir = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se'

/** What `useStepGestures` needs from the step. */
export type StepGesturesArgs = {
  /** The step's id. */
  id: string
  /** The step. */
  data: StepData
  /** The editor's actions; null outside the editor, where nothing can be changed. */
  actions: NodeActions | null
  /** The node types, for sizing. */
  registry: Registry
  /** What is drawn on the step besides its title, which needs room too. */
  deco: Decorations
}

/** The pointer gestures on a step: dragging a resize handle, double clicking an edge to reclaim room, and dragging the end of a start or end line. */
export function useStepGestures({ id, data, actions, registry, deco }: StepGesturesArgs) {
  const rf = useReactFlow()
  const absolutePosition = () => rf.getInternalNode(id)?.internals.positionAbsolute ?? { x: 0, y: 0 }

  /**
   * Resizes from one handle. The box is worked out from where the drag started, so the opposite side never moves: dragging the left
   * edge changes only the left edge, and so on. A step never gets narrower than 40, nor shorter than its title needs.
   */
  const startResize = (e: React.PointerEvent, dir: Dir) => {
    if (!actions) return
    e.stopPropagation()
    e.preventDefault()
    const zoom = rf.getViewport().zoom || 1
    const abs = absolutePosition()
    const start = { x: abs.x, y: abs.y, w: data.w, h: data.h }
    const px = e.clientX
    const py = e.clientY
    const spec0 = registry.nodes[data.typeKey]
    const grid = (v: number) => (actions.snap ? Math.round(v / 10) * 10 : Math.round(v))
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - px) / zoom
      const dy = (ev.clientY - py) / zoom
      let x0 = start.x
      let y0 = start.y
      let x1 = start.x + start.w
      let y1 = start.y + start.h
      if (dir.includes('w')) x0 = Math.min(x1 - 40, grid(start.x + dx))
      if (dir.includes('e')) x1 = Math.max(x0 + 40, grid(start.x + start.w + dx))
      // Shift on a corner keeps the proportions.
      if (ev.shiftKey && dir.length === 2) {
        const k = start.w / start.h
        const h = (x1 - x0) / k
        if (dir.includes('n')) y0 = y1 - h
        else y1 = y0 + h
      } else {
        if (dir.includes('n')) y0 = grid(start.y + dy)
        if (dir.includes('s')) y1 = grid(start.y + start.h + dy)
      }
      // The shortest the shape can be at this width: its title has to fit.
      const minH = Math.max(32, minNodeHeight(data.content.title, x1 - x0, spec0, deco))
      if (y1 - y0 < minH) {
        if (dir.includes('n')) y0 = y1 - minH
        else y1 = y0 + minH
      }
      actions.resizeNode(id, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      actions.resizeEnd(id)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  /**
   * Double clicking an edge gives back the room the shape does not need. Top or bottom: the height shrinks to what the text needs at the current
   * width (the opposite edge stays put). Left or right: the width shrinks to the text, and the height follows it. Groups are left alone.
   */
  const reclaim = (e: React.MouseEvent, dir: Dir) => {
    if (!actions || (dir !== 'n' && dir !== 's' && dir !== 'e' && dir !== 'w')) return
    e.stopPropagation()
    e.preventDefault()
    if (CONTAINER_TYPES.includes(data.typeKey)) return actions.reclaimGroup(id, dir)
    const abs = absolutePosition()
    const spec = registry.nodes[data.typeKey]
    const title = data.content.title
    let { w, h } = data
    let x = abs.x
    let y = abs.y
    if (dir === 'n' || dir === 's') {
      h = Math.min(data.h, Math.max(32, minNodeHeight(title, w, spec, deco)))
      if (dir === 'n') y = abs.y + data.h - h
    } else {
      // Only gives room back: a title that is wrapped stays wrapped the same way, so the width becomes that of its widest line.
      w = Math.max(40, tightNodeWidth(title, data.w, spec, deco))
      if (dir === 'w') x = abs.x + data.w - w
    }
    if (w === data.w && h === data.h) return
    actions.resizeNode(id, { x, y, w, h, fit: data.autoFit !== false })
    actions.resizeEnd(id)
  }

  /**
   * Drags the far end of a start or end line to make it longer or shorter. It only moves along the line, so the side never changes; it snaps to
   * the grid, is never shorter than 20, and never runs off the top or left of the canvas.
   */
  const startLineResize = (e: React.PointerEvent, kind: LineKind) => {
    const line = data[kind]
    if (!actions || !line) return
    e.stopPropagation()
    e.preventDefault()
    const abs = absolutePosition()
    const local = { x: 0, y: 0, w: data.w, h: data.h }
    const anchor = leadAnchor(local, line.side)
    const dir = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } }[line.side]
    const room = leadRoom({ x: abs.x, y: abs.y, w: data.w, h: data.h }, line.side)
    const move = (ev: PointerEvent) => {
      const p = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY })
      const along = (p.x - abs.x - anchor.x) * dir.x + (p.y - abs.y - anchor.y) * dir.y
      const length = Math.min(room, Math.max(20, actions.snap ? Math.round(along / 10) * 10 : Math.round(along)))
      actions.setLine(id, kind, { side: line.side, length })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return { startResize, reclaim, startLineResize }
}

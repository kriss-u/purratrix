import { leadAnchor, leadEnd, leadMarker } from '@purratrix/graph-core'
import type { StepData } from '../convert'
import type { LineKind } from '../editorTypes'
import type { NodeActions } from './NodeActions'

const KINDS: LineKind[] = ['startLine', 'endLine']
const LINE_COLOR = '#2563EB'

/** The step's start and end lines drawn as dashed leads, each with a wide invisible band so it can be hovered and clicked like a connector. */
export function StepLines({ id, data, actions }: { id: string; data: StepData; actions: NodeActions | null }) {
  return (
    <>
      {KINDS.map((kind) => {
        const line = data[kind]
        if (!line) return null
        const box = { x: 0, y: 0, w: data.w, h: data.h }
        const a = leadAnchor(box, line.side)
        const b = leadEnd(box, line)
        const picked = actions?.selectedLine?.id === id && actions.selectedLine.kind === kind
        const d = `M${a.x} ${a.y}L${b.x} ${b.y}`
        return (
          <svg key={kind} width="1" height="1" style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} aria-hidden>
            <path d={d} fill="none" stroke={LINE_COLOR} strokeWidth={picked ? 4.5 : 3} strokeDasharray="8 7" strokeLinecap="round" />
            <g dangerouslySetInnerHTML={{ __html: leadMarker(kind === 'startLine' ? 'start' : 'end', b, LINE_COLOR, line.side) }} />
            {/* A wide invisible band over the line, so it can be hovered and clicked like a connector. */}
            {actions && (
              <path
                d={d}
                className="nopan nodrag lead-hit"
                fill="none"
                stroke="transparent"
                strokeWidth={16}
                style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  actions.selectLine(id, kind)
                }}
                // The click must not reach the step, or React Flow would select the step and let go of the line.
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              />
            )}
            <text x={b.x + (line.side === 'left' ? -6 : line.side === 'right' ? 6 : 8)} y={b.y + (line.side === 'top' ? -4 : line.side === 'bottom' ? 14 : 4)} textAnchor={line.side === 'left' ? 'end' : 'start'} style={{ fontSize: 11, fontWeight: 500, pointerEvents: 'none' }} fill={LINE_COLOR}>
              {kind === 'startLine' ? 'Start' : 'End'}
            </text>
          </svg>
        )
      })}
    </>
  )
}

/** The draggable circles at the far end of the step's lines. Shown while the step is hovered or selected, and while the line itself is. */
export function StepLineHandles({ id, data, actions, active, onResize }: { id: string; data: StepData; actions: NodeActions; active: boolean; onResize: (e: React.PointerEvent, kind: LineKind) => void }) {
  return (
    <>
      {KINDS.map((kind) => {
        const line = data[kind]
        if (!line) return null
        const picked = actions.selectedLine?.id === id && actions.selectedLine.kind === kind
        if (!(active || picked)) return null
        const b = leadEnd({ x: 0, y: 0, w: data.w, h: data.h }, line)
        const vertical = line.side === 'top' || line.side === 'bottom'
        return (
          <div
            key={kind}
            className="nopan nodrag lead-end"
            style={{ left: b.x, top: b.y, cursor: vertical ? 'ns-resize' : 'ew-resize' }}
            title={`Drag to change the length of the ${kind === 'startLine' ? 'start' : 'end'} line`}
            onPointerDown={(e) => {
              actions.selectLine(id, kind)
              onResize(e, kind)
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          />
        )
      })}
    </>
  )
}

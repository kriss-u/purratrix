import { useReactFlow, type Node, type NodeProps } from '@xyflow/react'
import { useState } from 'react'
import type { StageData } from '../convert'
import { fontStyle, type DrawnFont } from './drawnText'
import { InlineEdit } from './InlineEdit'
import { useNodeActions } from './NodeActions'

type End = 'n' | 's' | 'w' | 'e'

/**
 * A stage divider: a thick bar, vertical or horizontal, with its label on any side. The node itself is just the bar;
 * the box around bar and label hangs off it and sizes itself to the label, so hover and selection cover both.
 */
export function StageNode({ id, data, selected }: NodeProps<Node<StageData, 'stage'>>) {
  const actions = useNodeActions()
  const rf = useReactFlow()
  const [hovered, setHovered] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editFont, setEditFont] = useState<DrawnFont | undefined>()
  const vertical = (data.orientation ?? 'vertical') === 'vertical'
  const side = data.labelSide ?? (vertical ? 'bottom' : 'left')

  /** Drags one end of the bar, which changes the length: the far end stays where it is. */
  const startResize = (e: React.PointerEvent, end: End) => {
    if (!actions) return
    e.stopPropagation()
    e.preventDefault()
    const move = (ev: PointerEvent) => actions.resizeStage(id, end, rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY }))
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const ends: End[] = vertical ? ['n', 's'] : ['w', 'e']
  const bar = (
    <div className="stage-barwrap" style={vertical ? { width: 4, height: data.h } : { width: data.h, height: 4 }}>
      <div className="stage-bar" style={{ width: '100%', height: '100%' }} />
      {(selected || hovered) && actions && !editing && ends.map((end) => <div key={end} className={`nopan nodrag stage-end stage-end-${end}`} onPointerDown={(e) => startResize(e, end)} />)}
    </div>
  )
  const label = editing ? (
    <InlineEdit
      value={data.label}
      onDone={(next) => {
        setEditing(false)
        if (next !== null && next !== data.label) actions?.renameStage(id, next)
      }}
      style={{ font: "600 14px/17px 'IBM Plex Sans', sans-serif", outline: 'none', background: 'transparent', color: '#000', minWidth: 40, whiteSpace: 'nowrap', ...fontStyle(editFont) }}
    />
  ) : (
    <div
      className="stage-label"
      onDoubleClick={(e) => {
        if (!actions) return
        const s = getComputedStyle(e.currentTarget)
        setEditFont({ family: s.fontFamily, size: s.fontSize, weight: s.fontWeight, style: s.fontStyle, stretch: s.fontStretch, color: s.color, letterSpacing: s.letterSpacing })
        setEditing(true)
      }}
    >
      {data.label}
    </div>
  )
  // Where the box is pinned so the bar lands exactly on the node: from the top or bottom edge for labels above or below, from the left or right for the sides.
  const pin: React.CSSProperties =
    side === 'bottom' ? { top: -4, left: '50%', transform: 'translateX(-50%)', flexDirection: 'column' }
    : side === 'top' ? { bottom: -4, left: '50%', transform: 'translateX(-50%)', flexDirection: 'column' }
    : side === 'right' ? { left: -4, top: '50%', transform: 'translateY(-50%)', flexDirection: 'row' }
    : { right: -4, top: '50%', transform: 'translateY(-50%)', flexDirection: 'row' }
  const labelFirst = side === 'top' || side === 'left'
  return (
    <div className="stage-node" style={vertical ? { width: 4, height: data.h } : { width: data.h, height: 4 }} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <div className="stage-box" style={pin}>
        {labelFirst && label}
        {bar}
        {!labelFirst && label}
      </div>
    </div>
  )
}

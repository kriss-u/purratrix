'use client'

import { Handle, Position, useReactFlow, type Node, type NodeProps } from '@xyflow/react'
import { hasDrawnIcon, tightNodeWidth, plainWeight, leadAnchor, leadEnd, leadMarker, leadRoom, minNodeHeight, nodeExtent, renderNode, resolveDeadline, type CompiledNode, type NodeSpec } from '@ecm/graph-core'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { CONTAINER_TYPES, MIN_FIT_W, type StageData, type StepData } from './convert'
import { useMeasureVersion } from '@/lib/measure'
import { useRegistry, useTerm } from './RegistryContext'

/** What the nodes can ask the editor to do: rename a step's title, or a stage's label. */
type NodeActions = {
  rename: (id: string, title: string) => void
  renameStage: (id: string, label: string) => void
  /** Sets a step's box, in canvas coordinates. The opposite corner stays put and the steps inside a group stay where they are. */
  resizeNode: (id: string, box: { x: number; y: number; w: number; h: number; fit?: boolean }) => void
  /** Double clicking a group's border: the group gives back the room its steps and title do not need on that side. */
  reclaimGroup: (id: string, dir: 'n' | 's' | 'e' | 'w') => void
  /** A group's title is being edited (or not): while it is, the group keeps room for the title at its top. */
  labelEditing: (id: string, on: boolean) => void
  /** Called when a resize ends, so the step can be moved off anything it now overlaps. */
  resizeEnd: (id: string) => void
  /** Drags one end of a stage divider to a point on the canvas. `n`/`s` are the top and bottom of a vertical bar, `w`/`e` the left and right of a horizontal one. */
  resizeStage: (id: string, end: 'n' | 's' | 'w' | 'e', point: { x: number; y: number }) => void
  /** Sets how a step's start or end line leaves it: the side and the length. */
  setLine: (id: string, kind: 'startLine' | 'endLine', line: { side: 'top' | 'right' | 'bottom' | 'left'; length: number }) => void
  /** The start or end line that is selected (by clicking it), and a way to select one. */
  selectedLine: { id: string; kind: 'startLine' | 'endLine' } | null
  selectLine: (id: string, kind: 'startLine' | 'endLine') => void
  snap: boolean
}
const NodeActionsContext = createContext<NodeActions | null>(null)
export const NodeActionsProvider = NodeActionsContext.Provider

const TITLE_MAX = 120

/** The font a piece of text is really drawn in, read from the page, so editing it in place can use exactly the same one. */
type DrawnFont = { family: string; size: string; weight: string; style: string; stretch: string; color: string; letterSpacing: string }
function readFont(el: Element | null): DrawnFont | undefined {
  if (!el) return undefined
  const s = getComputedStyle(el)
  return { family: s.fontFamily, size: s.fontSize, weight: s.fontWeight, style: s.fontStyle, stretch: s.fontStretch, color: s.fill && s.fill !== 'none' ? s.fill : s.color, letterSpacing: s.letterSpacing }
}
/** Where the drawn title sits inside its node (the box around all of its lines), in the node's own pixels. */
type TextBox = { x: number; y: number; w: number; h: number }
function readTextBox(root: Element | null): TextBox | undefined {
  const parts = [...(root?.querySelectorAll('.rm-title') ?? [])] as unknown as SVGGraphicsElement[]
  if (parts.length === 0) return undefined
  const boxes = parts.map((p) => p.getBBox())
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.width)) - x, h: Math.max(...boxes.map((b) => b.y + b.height)) - y }
}
const fontStyle = (f: DrawnFont | undefined): CSSProperties => (f ? { fontFamily: f.family, fontSize: f.size, fontWeight: f.weight, fontStyle: f.style, fontStretch: f.stretch, color: f.color, letterSpacing: f.letterSpacing, caretColor: f.color } : {})

/**
 * Text edited in place. It selects everything when it opens. Enter or clicking away keeps the change, Escape drops it,
 * and an empty result is dropped too since every title is required.
 */
function InlineEdit({ value, onDone, onType, allowEmpty, style }: { value: string; onDone: (next: string | null) => void; onType?: (text: string) => void; allowEmpty?: boolean; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  const finished = useRef(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    const range = document.createRange()
    range.selectNodeContents(el)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
  }, [])
  const finish = (keep: boolean) => {
    if (finished.current) return
    finished.current = true
    const next = (ref.current?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX)
    onDone(keep && (next || allowEmpty) ? next : null)
  }
  return (
    <div
      ref={ref}
      // nodrag nopan nowheel keep the canvas from treating clicks and keys inside the text as canvas actions.
      className="nodrag nopan nowheel inline-edit"
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      onBlur={() => finish(true)}
      onInput={(e) => onType?.((e.currentTarget.textContent ?? '').replace(/\s+/g, ' ').slice(0, TITLE_MAX))}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') {
          e.preventDefault()
          finish(true)
        } else if (e.key === 'Escape') {
          e.preventDefault()
          finish(false)
        }
      }}
      onPaste={(e) => {
        e.preventDefault()
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' '))
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      style={style}
    >
      {value}
    </div>
  )
}

/**
 * Where the in-place text sits: exactly over the drawn title and nowhere else, in the same font, size and color. The drawn title is
 * hidden while editing, so the text is replaced in place and the rest of the node (fill, border, icon) is untouched.
 */
function editorStyle(spec: NodeSpec, w: number, tb: TextBox | undefined, drawn: DrawnFont | undefined): CSSProperties {
  const centered = spec.shape === 'chip' || spec.key === 'condition'
  const expectedSize = 14
  // The drawn size is used as read, unless it is far from what the drawing is built with (then something else is scaling it).
  const drawnSize = parseFloat(drawn?.size ?? '')
  const fontSizeValue = drawnSize > 0 && Math.abs(drawnSize - expectedSize) / expectedSize < 0.3 ? drawnSize : expectedSize
  // The font is set property by property, with the same numbers the drawing uses (never the font shorthand, which can reset them): pre-wrap
  // keeps the drawn line breaks, and geometricPrecision lays glyphs out at the widths the drawing uses.
  const base: CSSProperties = {
    position: 'absolute',
    margin: 0,
    padding: 0,
    boxSizing: 'border-box',
    background: 'transparent',
    outline: 'none',
    zIndex: 5,
    cursor: 'text',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    textRendering: 'geometricPrecision',
    fontKerning: 'normal',
    // The family is copied from the drawn title itself, so it is always the very same face. The size and weight below are set by number.
    fontFamily: drawn?.family ?? "var(--font-plex), 'IBM Plex Sans', system-ui, sans-serif",
    fontStyle: drawn?.style ?? 'normal',
    fontStretch: drawn?.stretch ?? 'normal',
    letterSpacing: drawn?.letterSpacing ?? 'normal',
    color: spec.text,
    caretColor: spec.text,
    fontSize: fontSizeValue,
    fontWeight: drawn?.weight ?? plainWeight(spec.weight),
    lineHeight: '20px',
  }
  const icon = hasDrawnIcon(spec) ? 28 : 0
  const avail = w - 28 - icon
  // A few pixels of slack so a drawn line never wraps again from rounding.
  const slack = 8
  // The text area is as wide as the drawing wraps to; its lines stay centered on the drawn title.
  const left = tb ? (centered ? tb.x + tb.w / 2 - avail / 2 : tb.x) : centered ? icon + 14 : 14 + icon
  const mid = tb ? tb.y + tb.h / 2 : undefined
  return { ...base, left: left - slack / 2, width: avail + slack, top: mid ?? '50%', transform: 'translateY(-50%)', textAlign: centered ? 'center' : 'left' }
}

const SIDES: [string, Position][] = [
  ['top', Position.Top],
  ['right', Position.Right],
  ['bottom', Position.Bottom],
  ['left', Position.Left],
]

type Dir = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se'
const SIDE_DIRS: Dir[] = ['n', 's', 'e', 'w']
const CORNER_DIRS: Dir[] = ['nw', 'ne', 'sw', 'se']

/**
 * Whether Shift is held. While it is, resizing keeps the shape's proportions; otherwise it is freeform.
 */
function useShiftKey(active: boolean): boolean {
  const [shift, setShift] = useState(false)
  useEffect(() => {
    if (!active) return setShift(false)
    const on = (e: KeyboardEvent) => setShift(e.shiftKey)
    const off = () => setShift(false)
    window.addEventListener('keydown', on)
    window.addEventListener('keyup', on)
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('keydown', on)
      window.removeEventListener('keyup', on)
      window.removeEventListener('blur', off)
    }
  }, [active])
  return shift
}

/**
 * A step on the canvas. It draws the node with the same SVG renderer the public page uses.
 */
export function StepNode({ id, data, selected }: NodeProps<Node<StepData, 'step'>>) {
  const registry = useRegistry()
  const rf = useReactFlow()
  // The box, its resize handles and all four connection points show while the pointer is over the step or it is selected.
  const [hovered, setHovered] = useState(false)
  const resizable = selected || hovered
  const actions = useContext(NodeActionsContext)
  const spec = registry.nodes[data.typeKey]
  // Steps and groups can be renamed in place. A plain group's title is optional, so it may be emptied.
  const holder = spec?.shape === 'container' || spec?.shape === 'group'
  // A placed shared block is edited in the block itself: here its group can only be moved, connected or removed, and its steps moved and resized.
  const sharedBlock = (data.raw as { source?: string } | undefined)?.source === 'block'
  const canEdit = !!actions && !!spec && !sharedBlock && !data.shared
  const [editing, setEditing] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const measured = useMeasureVersion()
  // The text as typed while editing. The node redraws with it live, so the title keeps the node's own drawing, font and size.
  const [draft, setDraft] = useState<string | null>(null)
  const [editFont, setEditFont] = useState<DrawnFont | undefined>()
  const [editBox, setEditBox] = useState<TextBox | undefined>()
  const [editText, setEditText] = useState('')
  const origTitle = useRef('')
  /**
   * Resizes from one handle. The box is worked out from where the drag started, so the opposite side never moves: dragging the left
   * edge changes only the left edge, and so on. A step never gets narrower than 40, nor shorter than its title needs.
   */
  const startResize = (e: React.PointerEvent, dir: Dir) => {
    if (!actions) return
    e.stopPropagation()
    e.preventDefault()
    const zoom = rf.getViewport().zoom || 1
    const abs = rf.getInternalNode(id)?.internals.positionAbsolute ?? { x: 0, y: 0 }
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
    const abs = rf.getInternalNode(id)?.internals.positionAbsolute ?? { x: 0, y: 0 }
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
  const startLineResize = (e: React.PointerEvent, kind: 'startLine' | 'endLine') => {
    const line = data[kind]
    if (!actions || !line) return
    e.stopPropagation()
    e.preventDefault()
    const abs = rf.getInternalNode(id)?.internals.positionAbsolute ?? { x: 0, y: 0 }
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

  // The step's box with what hangs off it (condition pill, deadline chip): hover and selection outline all of it, since they are part of the step.
  const { termDates } = useTerm()
  const deadline = useMemo(() => resolveDeadline(data.content.deadline, termDates), [data.content.deadline, termDates])
  /** What is drawn over the step's top edge; the text keeps clear of it and the step is never narrower or shorter than it needs. */
  const deco = { condition: !!data.content.conditionText, deadlineLabel: deadline?.label }
  const ext = useMemo(
    () => nodeExtent({ w: data.w, h: data.h, conditionText: data.content.conditionText, deadlineLabel: deadline?.label }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `measured` is here because the pill's width depends on measured text
    [data.w, data.h, data.content.conditionText, deadline, measured],
  )
  const markup = useMemo(() => {
    const compiled: CompiledNode = {
      id,
      typeKey: data.typeKey,
      x: 0,
      y: 0,
      w: data.w,
      h: data.h,
      title: draft ?? data.content.title,
      why: data.content.why,
      links: data.content.links,
      requirement: data.content.requirement,
      deadline,
      conditionText: data.content.conditionText,
      titlePos: data.titlePos,
    }
    return renderNode(compiled, registry.nodes[data.typeKey])
  }, [id, data, registry, draft, measured, deadline])

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      ref={box}
      onDoubleClick={() => {
        if (!canEdit) return
        setEditFont(readFont(box.current?.querySelector('.rm-title') ?? null))
        const drawnBox = readTextBox(box.current)
        // A group with no title yet has no drawn text to copy the position from: the title goes where it will be drawn, at the top.
        const tx = data.titlePos?.x ?? 14
        const ty = data.titlePos?.y ?? 10
        setEditBox(drawnBox ?? (spec?.shape === 'group' ? { x: tx, y: ty + 2, w: Math.max(40, data.w - tx - 14), h: 16 } : undefined))
        if (spec?.shape === 'group') actions?.labelEditing(id, true)
        // Start from the lines as drawn, so the text opens with the same line breaks. (Container labels are drawn in capitals, so they start from the real title.)
        const lines = [...(box.current?.querySelectorAll('.rm-title') ?? [])].map((t) => t.textContent ?? '')
        origTitle.current = data.content.title
        setEditText(holder || lines.length === 0 ? data.content.title : lines.join('\n'))
        setEditing(true)
      }}
      className={`step-node${editing ? ' editing' : ''}${data.flag ? ' flagged' : ''}${data.dropTarget ? ' drop-target' : ''}`} style={{ width: data.w, height: data.h }} >
      {(['startLine', 'endLine'] as const).map((kind) => {
        const line = data[kind]
        if (!line) return null
        const box = { x: 0, y: 0, w: data.w, h: data.h }
        const a = leadAnchor(box, line.side)
        const b = leadEnd(box, line)
        const picked = actions?.selectedLine?.id === id && actions.selectedLine.kind === kind
        const d = `M${a.x} ${a.y}L${b.x} ${b.y}`
        return (
          <svg key={kind} width="1" height="1" style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} aria-hidden>
            <path d={d} fill="none" stroke="#2563EB" strokeWidth={picked ? 4.5 : 3} strokeDasharray="8 7" strokeLinecap="round" />
            <g dangerouslySetInnerHTML={{ __html: leadMarker(kind === 'startLine' ? 'start' : 'end', b, '#2563EB', line.side) }} />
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
            <text x={b.x + (line.side === 'left' ? -6 : line.side === 'right' ? 6 : 8)} y={b.y + (line.side === 'top' ? -4 : line.side === 'bottom' ? 14 : 4)} textAnchor={line.side === 'left' ? 'end' : 'start'} style={{ fontSize: 11, fontWeight: 500, pointerEvents: 'none' }} fill="#2563EB">
              {kind === 'startLine' ? 'Start' : 'End'}
            </text>
          </svg>
        )
      })}
      {actions && !editing &&
        (['startLine', 'endLine'] as const).map((kind) => {
          const line = data[kind]
          if (!line) return null
          // Shown while the step is hovered or selected, and for as long as the line itself is the selected thing.
          const picked = actions.selectedLine?.id === id && actions.selectedLine.kind === kind
          if (!(selected || hovered || picked)) return null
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
                startLineResize(e, kind)
              }}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
            />
          )
        })}
      <div className="step-bbox" style={{ left: -ext.left, top: -ext.top, width: data.w + ext.left + ext.right, height: data.h + ext.top + ext.bottom }} />
      <svg width={data.w} height={data.h} viewBox={`0 0 ${data.w} ${data.h}`} style={{ overflow: 'visible', display: 'block' }} dangerouslySetInnerHTML={{ __html: markup }} />
      {editing && spec && (
        <InlineEdit
          value={editText}
          allowEmpty={spec.shape === 'group'}
          onType={(t) => {
            setDraft(t)
            // A group's label is applied as you type, so when it wraps the steps below it are pushed down right away.
            if (holder && (t.trim() || spec.shape === 'group')) actions?.rename(id, t.trim())
          }}
          onDone={(next) => {
            if (spec.shape === 'group') actions?.labelEditing(id, false)
            setEditing(false)
            setDraft(null)
            if (holder) {
              // Escape (or an empty label) puts the original back; otherwise the typed label stays.
              actions?.rename(id, next ?? origTitle.current)
            } else if (next !== null && next !== data.content.title) {
              actions?.rename(id, next)
            }
          }}
          style={editorStyle(spec, data.w, editBox, editFont)}
        />
      )}
      {resizable && !editing && actions && !sharedBlock && !data.shared && (
        <>
          {SIDE_DIRS.map((d) => (
            <div key={d} className={`nopan nodrag rz rz-side rz-${d}`} onPointerDown={(e) => startResize(e, d)} onDoubleClick={(e) => reclaim(e, d)} />
          ))}
          {CORNER_DIRS.map((d) => (
            <div key={d} className={`nopan nodrag rz rz-corner rz-${d}`} onPointerDown={(e) => startResize(e, d)} />
          ))}
        </>
      )}
      {data.flag && <div className="flag-label">{data.flagText ?? 'Not on the route'}</div>}
      {SIDES.map(([sideId, position]) => (
        <Handle key={sideId} id={sideId} type="source" position={position} className={resizable ? 'show' : undefined} />
      ))}
    </div>
  )
}

/**
 * A stage divider: a thick bar, vertical or horizontal, with its label on any side. The node itself is just the bar;
 * the box around bar and label hangs off it and sizes itself to the label, so hover and selection cover both.
 */
export function StageNode({ id, data, selected }: NodeProps<Node<StageData, 'stage'>>) {
  const actions = useContext(NodeActionsContext)
  const rf = useReactFlow()
  const [hovered, setHovered] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editFont, setEditFont] = useState<DrawnFont | undefined>()
  const vertical = (data.orientation ?? 'vertical') === 'vertical'
  const side = data.labelSide ?? (vertical ? 'bottom' : 'left')
  /** Drags one end of the bar, which changes the length: the far end stays where it is. */
  const startResize = (e: React.PointerEvent, end: 'n' | 's' | 'w' | 'e') => {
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
  const ends: ('n' | 's' | 'w' | 'e')[] = vertical ? ['n', 's'] : ['w', 'e']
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

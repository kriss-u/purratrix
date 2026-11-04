import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { nodeExtent, renderNode, resolveDeadline, type CompiledNode } from '@ecm/graph-core'
import { useMemo, useRef, useState } from 'react'
import { useMeasureVersion } from '@/lib/measure'
import type { StepData } from '../convert'
import { useRegistry, useTerm } from '../RegistryContext'
import { editorStyle, readFont, readTextBox, type DrawnFont, type TextBox } from './drawnText'
import { InlineEdit } from './InlineEdit'
import { useNodeActions } from './NodeActions'
import { StepLineHandles, StepLines } from './StepLines'
import { useStepGestures, type Dir } from './useStepGestures'

const SIDES: [string, Position][] = [
  ['top', Position.Top],
  ['right', Position.Right],
  ['bottom', Position.Bottom],
  ['left', Position.Left],
]

const SIDE_DIRS: Dir[] = ['n', 's', 'e', 'w']
const CORNER_DIRS: Dir[] = ['nw', 'ne', 'sw', 'se']

/** A step on the canvas. It draws the node with the same SVG renderer the public page uses. */
export function StepNode({ id, data, selected }: NodeProps<Node<StepData, 'step'>>) {
  const registry = useRegistry()
  // The box, its resize handles and all four connection points show while the pointer is over the step or it is selected.
  const [hovered, setHovered] = useState(false)
  const resizable = selected || hovered
  const actions = useNodeActions()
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

  // The step's box with what hangs off it (condition pill, deadline chip): hover and selection outline all of it, since they are part of the step.
  const { termDates } = useTerm()
  const deadline = useMemo(() => resolveDeadline(data.content.deadline, termDates), [data.content.deadline, termDates])
  /** What is drawn over the step's top edge; the text keeps clear of it and the step is never narrower or shorter than it needs. */
  const deco = { condition: !!data.content.conditionText, deadlineLabel: deadline?.label }
  const { startResize, reclaim, startLineResize } = useStepGestures({ id, data, actions, registry, deco })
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

  /** Opens the in-place editor over the drawn title. */
  const beginEdit = () => {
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
  }

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      ref={box}
      onDoubleClick={beginEdit}
      className={`step-node${editing ? ' editing' : ''}${data.flag ? ' flagged' : ''}${data.dropTarget ? ' drop-target' : ''}`} style={{ width: data.w, height: data.h }} >
      <StepLines id={id} data={data} actions={actions} />
      {actions && !editing && <StepLineHandles id={id} data={data} actions={actions} active={!!selected || hovered} onResize={startLineResize} />}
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

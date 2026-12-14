import { Handle, Position, useStore, type Node, type NodeProps } from '@xyflow/react'
import { conditionPill, dueLabel, renderNode, resolveDeadline, type CompiledNode } from '@purratrix/graph-core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMeasureVersion } from '@/lib/measure'
import type { StepData } from '../flow'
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
  const canEdit = !!actions && !!spec
  const [editing, setEditing] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const measured = useMeasureVersion()
  // The text as typed while editing. The node redraws with it live, so the title keeps the node's own drawing, font and size.
  const [draft, setDraft] = useState<string | null>(null)
  const [editFont, setEditFont] = useState<DrawnFont | undefined>()
  const [editBox, setEditBox] = useState<TextBox | undefined>()
  const [editText, setEditText] = useState('')
  const origTitle = useRef('')
  // While the title is typed the connectors stay as they are; the ones it affected are routed again when editing ends (Enter, Escape or clicking away).
  const setTyping = actions?.typing
  useEffect(() => {
    if (!editing || !setTyping) return
    setTyping(true)
    return () => setTyping(false)
  }, [editing, setTyping])

  // The step's dates and term.
  const { termDates } = useTerm()
  const deadline = useMemo(() => resolveDeadline(data.content.deadline, termDates), [data.content.deadline, termDates])
  // A deadline that depends on the person is drawn as its rule, naming the step it counts from by that step's current title.
  const due = data.content.deadline ? undefined : data.content.due
  const anchorTitle = useStore((s) => (due?.step ? ((s.nodeLookup.get(due.step)?.data as StepData | undefined)?.content.title ?? undefined) : undefined))
  const dueText = due ? dueLabel(due, anchorTitle) : undefined
  /** What the step's footer shows; the step is never narrower or shorter than its footer needs. */
  const deco = { conditionText: conditionPill(data.content, registry.attributes ?? {}), deadlineLabel: deadline?.label ?? dueText }
  const { startResize, reclaim, startLineResize } = useStepGestures({ id, data, actions, registry, deco })
  const markup = useMemo(() => {
    const compiled: CompiledNode = {
      id,
      typeKey: data.typeKey,
      x: 0,
      y: 0,
      w: data.w,
      h: data.h,
      title: draft ?? data.content.title,
      details: data.content.details,
      links: data.content.links,
      condition: data.content.condition,
      deadline,
      ...(due && dueText && { due: { ...due, label: dueText, sentence: '' } }),
      conditionText: conditionPill(data.content, registry.attributes ?? {}),
      titlePos: data.titlePos,
    }
    return renderNode(compiled, registry.nodes[data.typeKey])
  }, [id, data, registry, draft, measured, deadline, due, dueText])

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
      <div className="step-bbox" style={{ left: 0, top: 0, width: data.w, height: data.h }} />
      <svg width={data.w} height={data.h} viewBox={`0 0 ${data.w} ${data.h}`} style={{ overflow: 'visible', display: 'block' }} dangerouslySetInnerHTML={{ __html: markup }} />
      {editing && spec && (
        <InlineEdit
          value={editText}
          allowEmpty={spec.shape === 'group'}
          onType={(t) => {
            setDraft(t)
            // The title is applied as you type: a group's label pushes the steps below it down when it wraps, and a step grows wider (or taller) with its text.
            if (t.trim() || spec.shape === 'group') actions?.rename(id, t.trim())
          }}
          onDone={(next) => {
            if (spec.shape === 'group') actions?.labelEditing(id, false)
            setEditing(false)
            setDraft(null)
            // Escape (or an empty title) puts the original back; otherwise the typed title stays.
            actions?.rename(id, next ?? origTitle.current)
          }}
          style={editorStyle(spec, data.w, editBox, editFont)}
        />
      )}
      {resizable && !editing && actions && (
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
      {/* A click on a connection point starts or finishes a connector; it must not also reach the step and select it. The wrapper draws nothing, so the points keep their place. */}
      <div style={{ display: 'contents' }} onClick={(e) => e.stopPropagation()}>
        {SIDES.map(([sideId, position]) => (
          <Handle key={sideId} id={sideId} type="source" position={position} className={hovered ? 'show' : undefined} />
        ))}
      </div>
    </div>
  )
}

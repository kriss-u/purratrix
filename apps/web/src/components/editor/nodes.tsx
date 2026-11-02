'use client'

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { renderNode, shortDate, type CompiledNode } from '@ecm/graph-core'
import { useMemo } from 'react'
import type { StageData, StepData } from './convert'
import { useRegistry } from './RegistryContext'

const SIDES: [string, Position][] = [
  ['top', Position.Top],
  ['right', Position.Right],
  ['bottom', Position.Bottom],
  ['left', Position.Left],
]

/**
 * A step on the canvas. It draws the node with the same SVG renderer the public page uses.
 */
export function StepNode({ id, data }: NodeProps<Node<StepData, 'step'>>) {
  const registry = useRegistry()
  const markup = useMemo(() => {
    const compiled: CompiledNode = {
      id,
      typeKey: data.typeKey,
      x: 0,
      y: 0,
      w: data.w,
      h: data.h,
      title: data.content.title,
      why: data.content.why,
      links: data.content.links,
      requirement: data.content.requirement,
      deadline: data.content.deadline ? { ...data.content.deadline, label: shortDate(data.content.deadline.date) } : undefined,
      conditionText: data.content.conditionText,
    }
    const drawn = renderNode(compiled, registry.nodes[data.typeKey])
    // An unlabeled Start or End draws nothing for readers. The editor shows a small dashed dot so it can be found, moved and connected.
    if (drawn === '' && (data.typeKey === 'start' || data.typeKey === 'end')) {
      const r = Math.min(data.w, data.h) / 2 - 1.5
      return `<circle cx="${data.w / 2}" cy="${data.h / 2}" r="${r}" fill="#fff" stroke="#2563EB" stroke-width="2" stroke-dasharray="3 2"/>`
    }
    return drawn
  }, [id, data, registry])

  return (
    <div className={`step-node${data.flag ? ' flagged' : ''}`} style={{ width: data.w, height: data.h }} title={(data.typeKey === 'start' || data.typeKey === 'end') && !data.content.title.trim() ? `Unlabeled ${data.typeKey}: readers see only the dashed line. Add a label to show a pill.` : undefined}>
      <svg width={data.w} height={data.h} viewBox={`0 0 ${data.w} ${data.h}`} style={{ overflow: 'visible', display: 'block' }} dangerouslySetInnerHTML={{ __html: markup }} />
      {data.flag && <div className="flag-label">Not on the route</div>}
      {SIDES.map(([sideId, position]) => (
        <Handle key={sideId} id={sideId} type="source" position={position} />
      ))}
    </div>
  )
}

/**
 * A stage divider: a thick vertical bar with its label underneath.
 */
export function StageNode({ data, selected }: NodeProps<Node<StageData, 'stage'>>) {
  return (
    <div className="stage-node" style={{ height: data.h, outline: selected ? '2px solid #2563EB' : 'none', outlineOffset: 4 }}>
      <div className="stage-bar" />
      <div className="stage-label">{data.label}</div>
    </div>
  )
}

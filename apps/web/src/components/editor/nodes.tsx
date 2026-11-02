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
    return renderNode(compiled, registry.nodes[data.typeKey])
  }, [id, data, registry])

  return (
    <div className={`step-node${data.flag ? ' flagged' : ''}`} style={{ width: data.w, height: data.h }}>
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

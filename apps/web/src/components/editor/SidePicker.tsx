'use client'

import { Box, Stack, Text } from '@chakra-ui/react'
import { leadMarker, renderNode, type CompiledNode, type ConditionClauseT, type ConnectorSpec, type Registry, type Point } from '@purratrix/graph-core'
import { useState } from 'react'
import { isMacNow, matches } from '@/lib/shortcuts'

/** A side of a step. */
export type Side = 'top' | 'right' | 'bottom' | 'left'

/** What the picker needs to draw a step. Both the editor's nodes and the saved document's inline steps fit. */
export type PickerStep = {
  /** The step's id. */
  id: string
  /** Its node type. */
  typeKey: string
  /** Its width. */
  w: number
  /** Its height. */
  h: number
  /** Where its title sits, if moved from the default. */
  titlePos?: Point
  /** What it says. */
  content: PickerContent
}

/** What a step in the picker says, as far as drawing it needs. */
export type PickerContent = {
  /** Its title. */
  title: string
  /** Its details, in markdown. */
  details: string
  /** Its links. */
  links: PickerLink[]
  /** Who it applies to. */
  condition: ConditionClauseT[]
}

/** A link on a step. */
export type PickerLink = {
  /** What the link says. */
  label: string
  /** Where it goes. */
  url: string
}

const SIDES: Side[] = ['top', 'right', 'bottom', 'left']

/**
 * An isolated view of one step, drawn the way the editor draws it, with a dot on each side. Clicking a dot chooses
 * where the connector leaves or arrives, and a short stub in the connector's own style shows the choice. For the route's start or end line (`lead`),
 * the stub is the line itself as the map draws it near the step: dashed, with the start dot or the end ring at its far end.
 */
export function SidePicker({ label, step, registry, side, connector, arrow, lead, onChange }: {
  label: string
  step: PickerStep
  registry: Registry
  side: Side
  connector?: ConnectorSpec
  arrow?: boolean
  /** Draw the route's start or end line instead of a connector stub. */
  lead?: 'start' | 'end'
  onChange: (side: Side) => void
}) {
  const [hover, setHover] = useState<Side | null>(null)
  const d = step
  // A start or end line is drawn longer than a stub, with its marker at the end, so it needs more room around the step.
  const PAD = lead ? 48 : 30
  const MAX_W = 240
  const MAX_H = 84
  const scale = Math.min(1, MAX_W / d.w, MAX_H / d.h)
  const w = d.w * scale
  const h = d.h * scale
  const compiled: CompiledNode = {
    id: d.id, typeKey: d.typeKey, x: 0, y: 0, w: d.w, h: d.h,
    title: d.content.title, details: d.content.details, links: d.content.links, condition: d.content.condition,
    titlePos: d.titlePos,
  }
  const markup = renderNode(compiled, registry.nodes[d.typeKey]).replace(' tabindex="0"', '').replace('role="button"', 'role="img"')
  const pt: Record<Side, [number, number]> = {
    top: [PAD + w / 2, PAD], right: [PAD + w, PAD + h / 2], bottom: [PAD + w / 2, PAD + h], left: [PAD, PAD + h / 2],
  }
  const out: Record<Side, [number, number]> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] }
  const [sx, sy] = pt[side]
  const [ox, oy] = out[side]
  const STUB = 22
  // How much of a start or end line is shown: enough for a couple of dashes and its marker.
  const LEAD_LEN = 36
  const stubEnd: [number, number] = arrow ? [sx + ox * 3, sy + oy * 3] : [sx + ox * STUB, sy + oy * STUB]
  const stubStart: [number, number] = arrow ? [sx + ox * STUB, sy + oy * STUB] : [sx, sy]
  const color = connector?.color ?? '#2563EB'
  // The label can hold a step's title, so the marker's id keeps only characters an SVG url(#id) reference can use.
  const markerId = `pick-arrow-${`${d.id}-${label}`.replace(/[^A-Za-z0-9_-]/g, '_')}`
  return (
    <Stack gap="1.5">
      <Text fontSize="sm" fontWeight="medium">{label}</Text>
      <Box borderWidth="1px" borderRadius="md" bg="bg.subtle" display="flex" justifyContent="center" py="1">
        <svg width={w + PAD * 2} height={h + PAD * 2} viewBox={`0 0 ${w + PAD * 2} ${h + PAD * 2}`} role="group" aria-label={label} style={{ display: 'block', maxWidth: '100%' }}>
          <g transform={`translate(${PAD} ${PAD}) scale(${scale})`} style={{ pointerEvents: 'none' }} dangerouslySetInnerHTML={{ __html: markup }} />
          <defs>
            <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill={color} />
            </marker>
          </defs>
          {lead ? (
            <>
              <line x1={sx} y1={sy} x2={sx + ox * LEAD_LEN} y2={sy + oy * LEAD_LEN} stroke={color} strokeWidth={connector?.width ?? 3} strokeDasharray={connector?.dash ?? '8 7'} strokeLinecap="round" />
              <g style={{ pointerEvents: 'none' }} dangerouslySetInnerHTML={{ __html: leadMarker(lead, { x: sx + ox * LEAD_LEN, y: sy + oy * LEAD_LEN }, color, side) }} />
            </>
          ) : (
            <line x1={stubStart[0]} y1={stubStart[1]} x2={stubEnd[0]} y2={stubEnd[1]} stroke={color} strokeWidth={connector ? Math.min(Math.max(connector.width, 1.5), 4) : 2} strokeDasharray={connector?.dash ?? undefined} strokeLinecap="round" markerEnd={arrow ? `url(#${markerId})` : undefined} />
          )}
          {SIDES.map((sd) => {
            const [cx, cy] = pt[sd]
            const on = sd === side
            return (
              <g key={sd} role="button" tabIndex={0} aria-label={`${label}: ${sd}`} aria-pressed={on} style={{ cursor: 'pointer', outline: 'none' }}
                onClick={() => onChange(sd)}
                onKeyDown={(e) => { if (matches(e, 'control.activate', isMacNow())) { e.preventDefault(); onChange(sd) } }}
                onMouseEnter={() => setHover(sd)} onMouseLeave={() => setHover(null)}>
                <circle cx={cx} cy={cy} r={12} fill="transparent" />
                <circle cx={cx} cy={cy} r={on ? 6 : hover === sd ? 5.5 : 4.5} fill={on ? '#2563EB' : '#fff'} stroke={on || hover === sd ? '#2563EB' : '#71717a'} strokeWidth={2} />
              </g>
            )
          })}
        </svg>
      </Box>
    </Stack>
  )
}


'use client'

import { isMacNow, matches } from '@/lib/shortcuts'
import { Box, Checkbox, Field } from '@chakra-ui/react'
import { useState } from 'react'
import { short, type Orientation, type Side } from './shared'

/**
 * The divider drawn with a label slot on each of its four sides. Clicking a slot puts the label there. "Automatic"
 * hands the choice back, in which case the slot the editor would use is shown in a lighter style.
 */
export function LabelSidePicker({ orientation, label, value, onChange }: { orientation: Orientation; label: string; value: Side | undefined; onChange: (v: Side | undefined) => void }) {
  const [hover, setHover] = useState<Side | null>(null)
  const auto: Side = orientation === 'vertical' ? 'bottom' : 'left'
  const current = value ?? auto
  const W = 300
  const H = 170
  const vertical = orientation === 'vertical'
  const shown = short(label)
  const tw = shown.length * 9 + 16
  type Slot = { x: number; y: number; anchor: 'start' | 'middle' | 'end' }
  const slot: Record<Side, Slot> = vertical
    ? { top: { x: 150, y: 26, anchor: 'middle' }, bottom: { x: 150, y: 158, anchor: 'middle' }, left: { x: 138, y: 97, anchor: 'end' }, right: { x: 162, y: 97, anchor: 'start' } }
    : { top: { x: 150, y: 70, anchor: 'middle' }, bottom: { x: 150, y: 120, anchor: 'middle' }, left: { x: 72, y: 100, anchor: 'end' }, right: { x: 228, y: 100, anchor: 'start' } }
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">Label position</Field.Label>
      <Box w="full" borderWidth="1px" borderRadius="md" bg="#fff" overflow="hidden">
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="radiogroup" aria-label="Label position" style={{ display: 'block' }}>
          {vertical
            ? <rect x="148" y="38" width="4" height="94" fill="#000" />
            : <rect x="80" y="83" width="140" height="4" fill="#000" />}
          {(['top', 'right', 'bottom', 'left'] as const).map((s) => {
            const { x, y, anchor } = slot[s]
            const on = s === current
            const hot = hover === s
            const hx = anchor === 'middle' ? x - tw / 2 : anchor === 'end' ? x - tw + 6 : x - 6
            return (
              <g
                key={s}
                role="radio"
                aria-checked={on}
                aria-label={s}
                tabIndex={0}
                style={{ cursor: 'pointer', outline: 'none' }}
                onClick={() => onChange(s)}
                onKeyDown={(e) => { if (matches(e, 'control.activate', isMacNow())) { e.preventDefault(); onChange(s) } }}
                onMouseEnter={() => setHover(s)}
                onMouseLeave={() => setHover(null)}
              >
                <rect x={hx} y={y - 20} width={tw} height="28" fill="transparent" />
                <text x={x} y={y} textAnchor={anchor} fontSize="16" fontWeight={on ? 700 : 500} fill={on || hot ? '#000' : '#a1a1aa'} style={{ pointerEvents: 'none' }}>{shown}</text>
              </g>
            )
          })}
        </svg>
      </Box>
      <Checkbox.Root checked={value === undefined} onCheckedChange={(e) => onChange(e.checked ? undefined : current)}>
        <Checkbox.HiddenInput />
        <Checkbox.Control />
        <Checkbox.Label fontSize="sm">Automatic ({auto})</Checkbox.Label>
      </Checkbox.Root>
    </Field.Root>
  )
}

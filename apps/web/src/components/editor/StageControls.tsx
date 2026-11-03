'use client'

import { Box, Button, Checkbox, Field, Flex, Menu, Portal, Stack, Text } from '@chakra-ui/react'
import type { NodeSpec } from '@ecm/graph-core'
import { useEffect, useState } from 'react'
import { PaletteSwatch } from './PaletteSwatch'

type Orientation = 'vertical' | 'horizontal'
type Side = 'top' | 'right' | 'bottom' | 'left'

/** A short form of the stage label for the small drawings. */
const short = (label: string, max = 8) => {
  const t = label.trim() || 'Label'
  return t.length > max ? t.slice(0, max - 1) + '…' : t
}

const ACCENT = '#2563EB'
const MUTED = '#71717a'

/**
 * Two cards, one per way a stage divider can run, each showing the bar. The current one is outlined.
 */
export function OrientationPicker({ value, label, onChange }: { value: Orientation; label: string; onChange: (v: Orientation) => void }) {
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">Orientation</Field.Label>
      <Flex direction="column" gap="3" w="full" role="radiogroup" aria-label="Orientation">
        {(['vertical', 'horizontal'] as const).map((o) => {
          const on = o === value
          return (
            <Box
              as="button"
              key={o}
              role="radio"
              aria-checked={on}
              aria-label={o === 'vertical' ? 'Vertical' : 'Horizontal'}
              display="block"
              w="full"
              h="150px"
              borderRadius="md"
              overflow="hidden"
              cursor="pointer"
              bg={on ? '#dbeafe' : '#fff'}
              _hover={{ bg: on ? '#dbeafe' : '#f4f4f5' }}
              borderColor={on ? ACCENT : '#d4d4d8'}
              borderWidth="3px"
              boxShadow={on ? `0 0 0 3px ${ACCENT}33` : 'none'}
              onClick={() => onChange(o)}
            >
              <svg width="100%" height="100%" viewBox="0 0 300 150" preserveAspectRatio="xMidYMid meet" aria-hidden style={{ display: 'block' }}>
                {o === 'vertical' ? (
                  <>
                    <rect x="146" y="10" width="8" height="90" fill="#000" />
                    <text x="150" y="134" textAnchor="middle" fontSize="28" fontWeight="500" fill="#000">{short(label, 14)}</text>
                  </>
                ) : (
                  <>
                    <rect x="120" y="71" width="172" height="8" fill="#000" />
                    <text x="108" y="84" textAnchor="end" fontSize="28" fontWeight="500" fill="#000">{short(label, 7)}</text>
                  </>
                )}
              </svg>
            </Box>
          )
        })}
      </Flex>
    </Field.Root>
  )
}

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
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChange(s) } }}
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

/** A step a stage can be glued from or to. */
export type GlueStep = { id: string; title: string; spec?: NodeSpec }
/** A start or end line a stage can be glued to. */
export type GlueLead = { value: string; name: string }
export type GlueEdge = { id: string; source: string; target: string }

type MenuChoice = { value: string; label: string; spec?: NodeSpec; /** A start or end line: drawn with the dot (at the left of the row) or the bullseye (at the right). */ marker?: 'start' | 'end'; disabled?: boolean; hint?: string }

/**
 * A custom dropdown whose rows each show a small drawing of the step next to its name.
 */
function ChoiceMenu({ label, value, placeholder, choices, onChange }: { label: string; value: string; placeholder: string; choices: MenuChoice[]; onChange: (v: string) => void }) {
  const current = choices.find((c) => c.value === value)
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">{label}</Field.Label>
      <Menu.Root positioning={{ placement: 'bottom-start', sameWidth: true }} onSelect={(d) => onChange(d.value)}>
        <Menu.Trigger asChild>
          <Button variant="outline" w="full" justifyContent="space-between" fontWeight="normal">
            <Flex align="center" gap="3" minW="0" flex="1">
              {current?.spec && <PaletteSwatch spec={current.spec} />}
              {current?.marker && <LeadSample kind={current.marker} />}
              <Text truncate color={current ? undefined : 'fg.muted'}>{current?.label ?? placeholder}</Text>
            </Flex>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden style={{ flexShrink: 0 }}><path d="M3.5 6 L8 10.5 L12.5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Button>
        </Menu.Trigger>
        <Portal>
          <Menu.Positioner>
            <Menu.Content maxH="72" overflowY="auto">
              {choices.map((c) => (
                <Menu.Item key={c.value} value={c.value} disabled={c.disabled} fontWeight={c.value === value ? 'semibold' : 'normal'}>
                  {c.spec ? <PaletteSwatch spec={c.spec} /> : c.marker ? <LeadSample kind={c.marker} /> : <Box w="48px" flexShrink={0} />}
                  <Box flex="1" minW="0">
                    <Text lineClamp="2">{c.label}</Text>
                    {c.hint && <Text fontSize="xs" color="fg.muted">{c.hint}</Text>}
                  </Box>
                  {c.value === value && <Box as="span" aria-hidden>✓</Box>}
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Positioner>
        </Portal>
      </Menu.Root>
    </Field.Root>
  )
}

/**
 * Where a stage is glued: pick the step the connector leaves from, then the step it arrives at. The second list
 * leaves out the first step, and only steps that a connector actually joins to it can be chosen. A start or end
 * line is picked in the first list and needs no second step.
 */
export function GlueFields({ value, steps, edges, leads, onChange }: { value: string; steps: GlueStep[]; edges: GlueEdge[]; leads: GlueLead[]; onChange: (connectorId: string | undefined) => void }) {
  const glued = edges.find((e) => e.id === value)
  const [from, setFrom] = useState(glued ? glued.source : value)
  // The connector chosen elsewhere (for example by dragging the stage onto it) moves the first dropdown too.
  useEffect(() => {
    if (glued) setFrom(glued.source)
    else if (value) setFrom(value)
  }, [glued, value])
  const isLead = from.startsWith('lead:')
  const between = (other: string) => edges.find((e) => e.source === from && e.target === other) ?? edges.find((e) => e.target === from && e.source === other)
  const firstChoices: MenuChoice[] = [
    { value: '', label: 'None (free)' },
    ...steps.map((s): MenuChoice => ({ value: s.id, label: s.title, spec: s.spec })),
    ...leads.map((l): MenuChoice => ({ value: l.value, label: l.name, marker: l.value.startsWith('lead:start:') ? 'start' : 'end' })),
  ]
  const secondChoices: MenuChoice[] = steps
    .filter((s) => s.id !== from)
    .map((s) => ({ value: s.id, label: s.title, spec: s.spec, disabled: !between(s.id), hint: between(s.id) ? undefined : 'No connector to the first step' }))
  const secondValue = glued ? (glued.source === from ? glued.target : glued.source) : ''
  return (
    <Stack gap="3">
      <ChoiceMenu
        label="Glued to connector from"
        value={from}
        placeholder="None (free)"
        choices={firstChoices}
        onChange={(v) => {
          setFrom(v)
          if (v === '') onChange(undefined)
          else if (v.startsWith('lead:')) onChange(v)
          else if (glued && (glued.source === v || glued.target === v)) return
          else onChange(undefined)
        }}
      />
      {from !== '' && !isLead && (
        <ChoiceMenu
          label="to"
          value={secondValue}
          placeholder="Choose a step"
          choices={secondChoices}
          onChange={(v) => {
            const e = between(v)
            if (e) onChange(e.id)
          }}
        />
      )}
    </Stack>
  )
}

/** A start or end line as drawn on the map: a dot and then the dashed line, or the dashed line and then the bullseye. */
function LeadSample({ kind }: { kind: 'start' | 'end' }) {
  return (
    <svg width="48" height="18" viewBox="0 0 48 18" aria-hidden style={{ display: 'block', flexShrink: 0 }}>
      {kind === 'start' ? (
        <>
          <line x1="8" y1="9" x2="47" y2="9" stroke="#2563EB" strokeWidth="3" strokeDasharray="6 5" />
          <circle cx="8" cy="9" r="6" fill="#2563EB" />
        </>
      ) : (
        <>
          <line x1="1" y1="9" x2="38" y2="9" stroke="#2563EB" strokeWidth="3" strokeDasharray="6 5" />
          <circle cx="40" cy="9" r="7" fill="#fff" stroke="#2563EB" strokeWidth="2.4" />
          <circle cx="40" cy="9" r="3" fill="#2563EB" />
        </>
      )}
    </svg>
  )
}

export function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Stack gap="0">
      <Button size="sm" variant="ghost" colorPalette="red" alignSelf="flex-start" onClick={onClick}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8h5.8l.6-8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {label}
      </Button>
    </Stack>
  )
}

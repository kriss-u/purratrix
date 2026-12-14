'use client'

import { Box, Button, Field, Flex, Menu, Portal, Stack, Text } from '@chakra-ui/react'
import { type NodeSpec } from '@purratrix/graph-core'
import { useEffect, useState } from 'react'
import { PaletteSwatch } from '../PaletteSwatch'

/** A step a stage can be glued from or to. */
export type GlueStep = {
  /** The step's id. */
  id: string
  /** Its title. */
  title: string
  /** Its node type, to draw it in the menu. */
  spec?: NodeSpec
}

/** A start or end line a stage can be glued to. */
export type GlueLead = {
  /** The line's glue id: `lead:start:<step id>` or `lead:end:<step id>`. */
  value: string
  /** What the menu calls it. */
  name: string
}

/** A connector a stage can be glued to. */
export type GlueEdge = {
  /** The connector's id. */
  id: string
  /** The step it leaves. */
  source: string
  /** The step it reaches. */
  target: string
}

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

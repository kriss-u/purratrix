'use client'

import { Box, Button, Dialog, Field, Flex, NativeSelect, Portal, Stack, Text } from '@chakra-ui/react'
import { CONTAINER_TYPES } from './flow'
import { SidePicker } from './SidePicker'
import { useRegistry } from './RegistryContext'
import { LEAD_MIN, leadRoom, type LeadLineT, type LeadSuggestion, type RoadmapDocT } from '@purratrix/graph-core'
import { useEffect, useMemo, useState } from 'react'

/** The start and end lines chosen in the dialog. */
export type StartEnd = {
  /** Where the start line goes; null for none. */
  start: LeadSuggestion | null
  /** Where the end line goes; null for none. */
  end: LeadSuggestion | null
}

const SIDES: [LeadLineT['side'], string][] = [
  ['top', 'Top'],
  ['right', 'Right'],
  ['bottom', 'Bottom'],
  ['left', 'Left'],
]

/**
 * One row of the dialog: which step the line is on, which side of it, and how long it is.
 */
function LineEditor({ title, hint, steps, value, onChange }: { title: string; hint: string; steps: RoadmapDocT['nodes']; value: LeadSuggestion | null; onChange: (v: LeadSuggestion | null) => void }) {
  const registry = useRegistry()
  const node = steps.find((s) => s.id === value?.nodeId)
  const room = node && value ? leadRoom(node, value.line.side) : 400
  /** Changing the step or side can leave a line too long for the room beside the step, so the length is pulled back in. */
  const set = (nodeId: string, line: LeadLineT) => {
    const n = steps.find((s) => s.id === nodeId)
    onChange({ nodeId, line: { ...line, length: Math.max(LEAD_MIN, Math.min(line.length, n ? leadRoom(n, line.side) : line.length)) } })
  }
  return (
    <Stack gap="2" p="3" borderWidth="1px" borderColor="border.muted" borderRadius="md">
      <Text fontWeight="semibold">{title}</Text>
      <Text fontSize="xs" color="fg.muted">{hint}</Text>
      <Field.Root>
        <Field.Label fontSize="sm">Step</Field.Label>
        <NativeSelect.Root size="sm">
          <NativeSelect.Field value={value?.nodeId ?? ''} onChange={(e) => (e.target.value ? set(e.target.value, value?.line ?? { side: 'top', length: 60 }) : onChange(null))}>
            <option value="">No line</option>
            {steps.map((s) => (
              <option key={s.id} value={s.id}>{s.source === 'inline' ? s.content.title : s.id}</option>
            ))}
          </NativeSelect.Field>
          <NativeSelect.Indicator />
        </NativeSelect.Root>
      </Field.Root>
      {value && (
        <Stack gap="3">
          {node && node.source === 'inline' && (
            <SidePicker label="Side" step={node} registry={registry} side={value.line.side} connector={registry.connectors['lead']} lead={title === 'Start' ? 'start' : 'end'} onChange={(side) => set(value.nodeId, { ...value.line, side })} />
          )}
          <Field.Root>
            <Field.Label fontSize="sm">Length</Field.Label>
            <Flex align="center" gap="1">
              <Button size="xs" variant="outline" aria-label="Shorter" disabled={value.line.length <= LEAD_MIN} onClick={() => set(value.nodeId, { ...value.line, length: value.line.length - 10 })}>-</Button>
              <Text fontSize="sm" minW="10" textAlign="center">{value.line.length}</Text>
              <Button size="xs" variant="outline" aria-label="Longer" disabled={value.line.length >= room} onClick={() => set(value.nodeId, { ...value.line, length: value.line.length + 10 })}>+</Button>
            </Flex>
          </Field.Root>
        </Stack>
      )}
    </Stack>
  )
}

/**
 * Asks where the route starts and ends. It opens with a suggestion (the first and last step of the route) that the author can change.
 */
export function StartEndDialog({ open, doc, suggestion, confirmLabel, onCancel, onConfirm }: { open: boolean; doc: RoadmapDocT; suggestion: StartEnd; confirmLabel: string; onCancel: () => void; onConfirm: (v: StartEnd) => void }) {
  const [value, setValue] = useState<StartEnd>(suggestion)
  // Each time the dialog opens it starts from the current suggestion.
  useEffect(() => {
    if (open) setValue(suggestion)
  }, [open, suggestion])
  const steps = useMemo(() => doc.nodes.filter((n) => !CONTAINER_TYPES.includes(n.typeKey)), [doc])
  return (
    <Dialog.Root open={open} onOpenChange={(e) => !e.open && onCancel()}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Where does the route start and end?</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="3">
                <Text fontSize="sm" color="fg.muted">
                  A dashed line marks each end of the route. We picked the first and last step of your route. Change them if they are wrong.
                </Text>
                <LineEditor title="Start" hint="Readers begin here." steps={steps} value={value.start} onChange={(start) => setValue((v) => ({ ...v, start }))} />
                <LineEditor title="End" hint="The route finishes here." steps={steps} value={value.end} onChange={(end) => setValue((v) => ({ ...v, end }))} />
                <Box />
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" onClick={onCancel}>Cancel</Button>
              <Button onClick={() => onConfirm(value)}>{confirmLabel}</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

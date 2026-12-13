import { Heading, Separator, Stack, Text } from '@chakra-ui/react'
import type { Registry } from '@purratrix/graph-core'
import type { FlowNode } from '../convert'
import type { LineKind } from '../editorTypes'
import { SidePicker } from '../SidePicker'
import { DeleteButton } from '../StageControls'
import { LengthStepper } from './LengthStepper'
import type { LineSpec, PickedLine } from './types'

/** The panel for a start or end line selected by clicking it: the side it leaves from, its length, and removing the mark. */
export function LinePanel({ picked, nodes, registry, onLine, onClear }: { picked: PickedLine; nodes: FlowNode[]; registry: Registry; onLine: (id: string, kind: LineKind, line: LineSpec) => void; onClear: () => void }) {
  const { id, kind, line } = picked
  const label = kind === 'startLine' ? 'Start' : 'End'
  const n = nodes.find((x) => x.id === id)
  return (
    <Stack gap="3.5" p="6">
      <Heading as="h2" fontSize="lg" fontWeight="semibold">{label} line</Heading>
      <Text fontSize="sm" color="fg.muted">Where the route {kind === 'startLine' ? 'begins' : 'finishes'}. Drag the circle at its end to change its length.</Text>
      {n && n.data.kind === 'step' && (
        <SidePicker label={kind === 'startLine' ? 'Attached to' : 'Leaves from'} step={{ ...n.data, id: n.id }} registry={registry} side={line.side} connector={registry.connectors['lead']} lead={kind === 'startLine' ? 'start' : 'end'} onChange={(v) => onLine(id, kind, { ...line, side: v })} />
      )}
      <LengthStepper value={line.length} min={20} max={400} onChange={(length) => onLine(id, kind, { ...line, length })} />
      <Separator />
      <DeleteButton label={`Remove the ${label.toLowerCase()} mark`} onClick={onClear} />
    </Stack>
  )
}

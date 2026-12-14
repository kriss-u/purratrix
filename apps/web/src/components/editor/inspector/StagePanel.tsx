import { Separator, Stack, Text } from '@chakra-ui/react'
import type { Registry } from '@purratrix/graph-core'
import { CONTAINER_TYPES, type FlowEdge, type FlowNode, type StageData } from '../flow'
import { DeleteButton, GlueFields, LabelSidePicker, OrientationPicker, type GlueLead, type GlueStep } from '../StageControls'
import { LengthStepper } from './LengthStepper'
import { TextField } from './TextField'

/** What the `StagePanel` takes. */
export type StagePanelProps = {
  /** The stage. */
  node: FlowNode
  /** The canvas nodes. */
  nodes: FlowNode[]
  /** The canvas edges. */
  edges: FlowEdge[]
  /** The node and connector types. */
  registry: Registry
  /** Changes the stage. */
  onStage: (id: string, patch: Partial<StageData>) => void
  /** Deletes the stage. */
  onDelete: () => void
}

/** The panel for a stage divider: label, direction, length, and the connector or line it is glued to. */
export function StagePanel({ node, nodes, edges, registry, onStage, onDelete }: StagePanelProps) {
  const d = node.data as StageData
  return (
    <Stack gap="3.5" p="6">
      <TextField label="Label" value={d.label} onChange={(v) => onStage(node.id, { label: v })} />
      <OrientationPicker label={d.label} value={d.orientation ?? 'vertical'} onChange={(v) => onStage(node.id, { orientation: v })} />
      <LabelSidePicker orientation={d.orientation ?? 'vertical'} label={d.label} value={d.labelSide} onChange={(v) => onStage(node.id, { labelSide: v })} />
      <LengthStepper value={d.h} min={20} max={1000} onChange={(h) => onStage(node.id, { h })} />
      <GlueFields
        key={node.id}
        value={d.connectorId ?? ''}
        onChange={(v) => onStage(node.id, { connectorId: v, at: v ? 0.5 : undefined })}
        edges={edges.map((e) => ({ id: e.id, source: e.source, target: e.target }))}
        steps={nodes.flatMap((n): GlueStep[] => (n.data.kind === 'step' && !CONTAINER_TYPES.includes(n.data.typeKey) ? [{ id: n.id, title: n.data.content.title || n.id, spec: registry.nodes[n.data.typeKey] }] : []))}
        leads={nodes.flatMap((n): GlueLead[] => {
          if (n.data.kind !== 'step') return []
          const name = n.data.content.title || n.id
          return [
            ...(n.data.startLine ? [{ value: `lead:start:${n.id}`, name: `Start line (${name})` }] : []),
            ...(n.data.endLine ? [{ value: `lead:end:${n.id}`, name: `End line (${name})` }] : []),
          ]
        })}
      />
      <Text fontSize="xs" color="fg.muted">A glued stage sits on its connector or start or end line, slides along it when dragged and follows it when steps move. Drop a stage near a connector to glue it.</Text>
      <Separator />
      <DeleteButton label="Delete stage" onClick={onDelete} />
    </Stack>
  )
}

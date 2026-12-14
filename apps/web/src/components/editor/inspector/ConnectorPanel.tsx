import { Button, Separator, Stack, Text } from '@chakra-ui/react'
import type { Registry } from '@purratrix/graph-core'
import type { FlowEdge, FlowNode } from '../flow'
import { SidePicker, type Side } from '../SidePicker'
import { DeleteButton } from '../StageControls'
import { ConnectorStyleSelect } from './ConnectorStyleSelect'

/** What the `ConnectorPanel` takes. */
export type ConnectorPanelProps = {
  /** The connector. */
  edge: FlowEdge
  /** The canvas nodes. */
  nodes: FlowNode[]
  /** The node and connector types. */
  registry: Registry
  /** Changes the connector's type. */
  onConnector: (id: string, key: string) => void
  /** Chooses the side of a step the connector leaves from or arrives at. */
  onEdgeSide: (id: string, end: 'source' | 'target', side: Side) => void
  /** Hands the connector back to automatic routing. */
  onEdgeAuto: (id: string) => void
  /** Deletes the connector. */
  onDelete: () => void
}

/** The panel for a selected connector: its style, the sides it leaves and arrives at, and a way back to automatic routing. */
export function ConnectorPanel({ edge, nodes, registry, onConnector, onEdgeSide, onEdgeAuto, onDelete }: ConnectorPanelProps) {
  const ends = [['source', 'Leaves from', edge.source, edge.sourceHandle], ['target', 'Arrives at', edge.target, edge.targetHandle]] as const
  return (
    <Stack gap="3.5" p="6">
      <ConnectorStyleSelect
        value={edge.data?.connectorKey ?? 'route'}
        onChange={(v) => onConnector(edge.id, v)}
        connectors={Object.values(registry.connectors).filter((c) => c.key !== 'stage_divider')}
      />
      {ends.map(([end, label, id, side]) => {
        const n = nodes.find((x) => x.id === id)
        const spec = registry.connectors[edge.data?.connectorKey ?? 'route']
        if (!n || n.data.kind !== 'step') return null
        return (
          <SidePicker key={end} label={label} step={{ ...n.data, id: n.id }} registry={registry} side={(side ?? 'right') as Side} connector={spec} arrow={end === 'target'} onChange={(v) => onEdgeSide(edge.id, end, v)} />
        )
      })}
      <Text fontSize="xs" color="fg.muted">Drag any part of the line to move it sideways, or drag an end to a different step. Choosing a side here keeps it that way.</Text>
      <Button size="sm" variant="subtle" alignSelf="flex-start" onClick={() => onEdgeAuto(edge.id)}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        Reset to automatic routing
      </Button>
      <Separator />
      <DeleteButton label="Delete connector" onClick={onDelete} />
    </Stack>
  )
}

import { Box, Button, Flex, Heading, Stack, Text } from '@chakra-ui/react'
import { leadMarker, type CompileIssue, type Registry } from '@purratrix/graph-core'
import type { FlowNode } from '../convert'
import type { LineKind } from '../editorTypes'
import { SidePicker } from '../SidePicker'
import { IssueList } from './IssueList'
import { LengthStepper } from './LengthStepper'
import type { LineSpec, RouteState } from './types'

/** The start or end marker on a short dashed line, as the map draws it, for a route end that is not marked yet. */
function EndSample({ kind, color }: { kind: LineKind; color: string }) {
  const start = kind === 'startLine'
  return (
    <svg width="64" height="24" viewBox="0 0 64 24" aria-hidden style={{ display: 'block', flexShrink: 0 }}>
      <line x1={start ? 12 : 4} y1="12" x2={start ? 60 : 52} y2="12" stroke={color} strokeWidth="3" strokeDasharray="6 5" strokeLinecap="round" />
      <g dangerouslySetInnerHTML={{ __html: leadMarker(start ? 'start' : 'end', { x: start ? 10 : 54, y: 12 }, color, start ? 'left' : 'right') }} />
    </svg>
  )
}

/**
 * The start and end of the route, drawn the way the map draws them: a marked one shows its step with its dashed line, a dot on each side to move where
 * the line leaves from, and its length; one not marked yet shows the marker and a button to pick its step.
 */
function RouteEnds({ route, nodes, registry, onPick, onLine }: { route: RouteState; nodes: FlowNode[]; registry: Registry; onPick: (kind: LineKind) => void; onLine: (id: string, kind: LineKind, line: LineSpec) => void }) {
  const lead = registry.connectors['lead']
  const color = lead?.color ?? '#2563EB'
  return (
    <Stack gap="3">
      <Text fontSize="sm" fontWeight="semibold">Start and end of the route</Text>
      {([['startLine', 'Start', route.start], ['endLine', 'End', route.end]] as const).map(([kind, label, mark]) => {
        const n = mark ? nodes.find((x) => x.id === mark.id) : undefined
        if (mark && n && n.data.kind === 'step') {
          const title = n.data.content.title || 'Untitled step'
          return (
            <Stack key={kind} gap="2" borderWidth="1px" borderColor="border.muted" borderRadius="md" p="3">
              <SidePicker label={`${label}: ${title}`} step={{ ...n.data, id: n.id }} registry={registry} side={mark.line.side} connector={lead} lead={kind === 'startLine' ? 'start' : 'end'} onChange={(side) => onLine(mark.id, kind, { ...mark.line, side })} />
              <Flex align="center" justify="space-between" gap="2" wrap="wrap">
                <LengthStepper value={mark.line.length} min={20} max={400} onChange={(length) => onLine(mark.id, kind, { ...mark.line, length })} />
                <Button size="xs" variant="outline" onClick={() => onPick(kind)}>Pick another step</Button>
              </Flex>
            </Stack>
          )
        }
        return (
          <Flex key={kind} align="center" gap="3" borderWidth="1px" borderStyle="dashed" borderColor="border.emphasized" borderRadius="md" p="3">
            <EndSample kind={kind} color={color} />
            <Box flex="1" minW="0">
              <Text fontSize="sm" fontWeight="medium">{label}</Text>
              <Text fontSize="xs" color="fg.muted">Not marked yet</Text>
            </Box>
            <Button size="xs" onClick={() => onPick(kind)}>Pick a step</Button>
          </Flex>
        )
      })}
      <Text fontSize="xs" color="fg.muted">Click a dot to move where a line leaves its step, or drag the circle at the end of a line on the map. You will be asked when you publish if they are not marked.</Text>
    </Stack>
  )
}

/** What the panel shows when nothing is selected: the publish check and the start and end of the route. */
export function PublishCheckPanel({ issues, route, nodes, registry, onPick, onLine }: { issues: CompileIssue[]; route: RouteState; nodes: FlowNode[]; registry: Registry; onPick: (kind: LineKind) => void; onLine: (id: string, kind: LineKind, line: LineSpec) => void }) {
  return (
    <Stack gap="3.5" p="6">
      <Heading as="h2" fontSize="lg" fontWeight="semibold">Publish check</Heading>
      <IssueList issues={issues} />
      <Text fontSize="sm" color="fg.muted">
        Select a step, a stage or a connector to edit it. Drag from a dot on a step to another step to connect them.
      </Text>
      {route.hasSteps && <RouteEnds route={route} nodes={nodes} registry={registry} onPick={onPick} onLine={onLine} />}
      <Text fontSize="sm" color="fg.muted">
        Steps not connected to the route are flagged "Not on the route". They still publish, and the roadmap is marked as needing review. Groups do not need the route.
      </Text>
    </Stack>
  )
}

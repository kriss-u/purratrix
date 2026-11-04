import { Box, Button, Flex, Heading, NativeSelect, Stack, Text } from '@chakra-ui/react'
import type { CompileIssue } from '@ecm/graph-core'
import type { LineKind } from '../editorTypes'
import { IssueList } from './IssueList'
import type { LineSpec, RouteState } from './types'

const SIDE_OPTIONS = [['top', 'Top'], ['right', 'Right'], ['bottom', 'Bottom'], ['left', 'Left']] as const

/** The start and end of the route: whether each is marked, how to pick a step for it, and which side its line leaves from. */
function RouteEnds({ route, onPick, onLine }: { route: RouteState; onPick: (kind: LineKind) => void; onLine: (id: string, kind: LineKind, line: LineSpec) => void }) {
  return (
    <Box borderWidth="1px" borderColor="border.muted" borderRadius="md" p="3">
      <Text fontSize="sm" fontWeight="semibold" mb="2">Start and end of the route</Text>
      <Stack gap="2">
        {([['startLine', 'Start', route.start], ['endLine', 'End', route.end]] as const).map(([kind, label, mark]) => (
          <Stack key={kind} gap="1.5">
            <Flex align="center" justify="space-between" gap="2">
              <Text fontSize="sm" color={mark ? 'fg' : 'fg.muted'}>{label}: {mark ? 'marked' : 'not marked yet'}</Text>
              <Button size="xs" variant="outline" onClick={() => onPick(kind)}>{mark ? 'Pick another' : 'Pick a step'}</Button>
            </Flex>
            {mark && (
              <Flex align="center" gap="2">
                <Text fontSize="xs" color="fg.muted">Leaves from</Text>
                <NativeSelect.Root size="xs" w="auto">
                  <NativeSelect.Field value={mark.line.side} onChange={(e) => onLine(mark.id, kind, { ...mark.line, side: e.target.value as LineSpec['side'] })}>
                    {SIDE_OPTIONS.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
                  </NativeSelect.Field>
                  <NativeSelect.Indicator />
                </NativeSelect.Root>
              </Flex>
            )}
          </Stack>
        ))}
      </Stack>
      <Text fontSize="xs" color="fg.muted" mt="2">Drag the circle at the end of a line to change its length. You will be asked when you publish if they are not marked.</Text>
    </Box>
  )
}

/** What the panel shows when nothing is selected: the publish check and the start and end of the route. */
export function PublishCheckPanel({ issues, route, onPick, onLine }: { issues: CompileIssue[]; route: RouteState; onPick: (kind: LineKind) => void; onLine: (id: string, kind: LineKind, line: LineSpec) => void }) {
  return (
    <Stack gap="3.5" p="6">
      <Heading as="h2" fontSize="lg" fontWeight="semibold">Publish check</Heading>
      <IssueList issues={issues} />
      <Text fontSize="sm" color="fg.muted">
        Select a step, a stage or a connector to edit it. Drag from a dot on a step to another step to connect them.
      </Text>
      {route.hasSteps && <RouteEnds route={route} onPick={onPick} onLine={onLine} />}
      <Text fontSize="sm" color="fg.muted">
        Steps not connected to the route are flagged "Not on the route". They still publish, and the roadmap is marked as needing review. Groups do not need the route.
      </Text>
    </Stack>
  )
}

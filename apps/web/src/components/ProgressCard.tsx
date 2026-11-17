import { Box, Flex, Text } from '@chakra-ui/react'
import { STATUS_COLORS, STATUS_NAMES, type ProgressCounts, type StatusOrNone } from '@ecm/graph-core'
import { StatusSwatch } from '@/components/StatusIcon'

const ROWS: StatusOrNone[] = ['done', 'in_progress', 'skipped', 'not_started']
const WORDS: Record<StatusOrNone, string> = { done: 'done', in_progress: 'in progress', skipped: 'skipped', not_started: 'not started' }

/**
 * "Your progress" (hi-fi RM-03): a bar split into done, in progress, skipped and not started, with a count for each. Only steps that apply to the student
 * are counted, so a step that is faded for them never counts against them.
 */
export function ProgressCard({ counts }: { counts: ProgressCounts }) {
  if (counts.total === 0) return null
  return (
    <Box borderWidth="1px" borderColor="border.muted" borderRadius="lg" p="4" mb="5">
      <Text fontWeight="semibold" mb="1">Your progress</Text>
      <Text fontSize="xs" color="fg.muted" mb="3">You set these on each step.</Text>
      <Flex h="8px" borderRadius="full" overflow="hidden" borderWidth="1px" borderColor="gray.200" mb="3" role="img" aria-label={`${counts.done} of ${counts.total} steps done`}>
        {ROWS.map((r) => (counts[r] ? <Box key={r} flex={counts[r]} style={{ background: r === 'not_started' ? '#F4F4F5' : STATUS_COLORS[r] }} /> : null))}
      </Flex>
      <Flex direction="column" gap="2">
        {ROWS.map((r) => (
          <Flex key={r} align="center" gap="2.5" fontSize="sm" title={STATUS_NAMES[r]}>
            <StatusSwatch status={r} />
            <Text>{counts[r]} {WORDS[r]}</Text>
          </Flex>
        ))}
      </Flex>
      <Text fontSize="xs" color="fg.muted" mt="3">of {counts.total} steps</Text>
    </Box>
  )
}

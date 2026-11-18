'use client'

import { Box, Flex, Grid, Text } from '@chakra-ui/react'
import { STATUS_COLORS, STATUS_NAMES, type ProgressCounts, type StatusOrNone } from '@ecm/graph-core'
import { useState } from 'react'
import { ChevronDownIcon } from '@/components/editor/icons'
import { StatusSwatch } from '@/components/StatusIcon'

const ROWS: StatusOrNone[] = ['done', 'in_progress', 'skipped', 'not_started']
const WORDS: Record<StatusOrNone, string> = { done: 'done', in_progress: 'in progress', skipped: 'skipped', not_started: 'not started' }

/**
 * "Your progress" (hi-fi RM-03), as a small panel on the map's top left, above the key dates and in the same style: a bar split into done, in progress,
 * skipped and not started, with a count for each. The header keeps the done count in view when it is folded. Only steps that apply to the student are
 * counted, so a step that is faded for them never counts against them.
 */
export function ProgressCard({ counts }: { counts: ProgressCounts }) {
  const [open, setOpen] = useState(true)
  if (counts.total === 0) return null
  return (
    <Box bg="bg.panel/75" backdropFilter="blur(8px)" borderWidth="1px" borderColor="border.muted" borderRadius="lg" boxShadow="md" role="region" aria-label="Your progress">
      <Flex as="button" w="full" align="center" gap="2" px="2.5" py="1.5" fontSize="xs" fontWeight="semibold" onClick={() => setOpen((o) => !o)} aria-expanded={open} title={open ? 'Hide your progress' : 'Show your progress'} cursor="pointer">
        <Text flex="1" textAlign="start">Your progress</Text>
        <Text fontWeight="medium" color="fg.muted">{counts.done}/{counts.total}</Text>
        <Box transform={open ? undefined : 'rotate(-90deg)'} transition="transform 0.15s"><ChevronDownIcon /></Box>
      </Flex>
      {open && (
        <Box px="2.5" pb="2">
          <Flex h="6px" borderRadius="full" overflow="hidden" borderWidth="1px" borderColor="gray.200" mb="2" role="img" aria-label={`${counts.done} of ${counts.total} steps done`}>
            {ROWS.map((r) => (counts[r] ? <Box key={r} flex={counts[r]} style={{ background: r === 'not_started' ? '#F4F4F5' : STATUS_COLORS[r] }} /> : null))}
          </Flex>
          <Grid templateColumns="1fr" gap="1">
            {ROWS.map((r) => (
              <Flex key={r} align="center" gap="2" fontSize="xs" title={STATUS_NAMES[r]}>
                <Box transform="scale(0.8)" transformOrigin="left center" w="29px" flexShrink={0}><StatusSwatch status={r} /></Box>
                <Text>{counts[r]} {WORDS[r]}</Text>
              </Flex>
            ))}
          </Grid>
          <Text fontSize="11px" color="fg.muted" mt="1.5">Mark a step by hovering it.</Text>
        </Box>
      )}
    </Box>
  )
}

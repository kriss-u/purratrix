'use client'

import { Box, Flex, Grid, Text } from '@chakra-ui/react'
import { STATUS_COLORS, STATUS_NAMES, type ProgressCounts, type StatusOrNone } from '@purratrix/graph-core'
import { useState } from 'react'
import { ChevronDownIcon } from '@/components/editor/icons'
import type { MapControls } from '@/components/RoadmapViewer'
import { StatusSwatch } from '@/components/StatusIcon'

const ROWS: StatusOrNone[] = ['done', 'in_progress', 'skipped', 'not_started']
const WORDS: Record<StatusOrNone, string> = { done: 'done', in_progress: 'in progress', skipped: 'skipped', not_started: 'not started' }

/**
 * "Your progress" (hi-fi RM-03), as a small panel on the map's top left, above the key dates and in the same style: a bar split into done, in progress,
 * skipped and not started, with a count for each. The header keeps the done count in view when it is folded. Only steps that apply to the student are
 * counted, so a step that is faded for them never counts against them.
 *
 * The in progress line moves the map to the next step in progress along the route (and round again). Hiding completed steps is a switch above the map,
 * beside "Hide steps that do not apply".
 */
export function ProgressCard({ counts, inProgress, map }: { counts: ProgressCounts; /** The steps in progress that are on the map, in route order. */ inProgress: string[]; map: MapControls }) {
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
            {ROWS.map((r) => {
              const row = (
                <>
                  <Box transform="scale(0.8)" transformOrigin="left center" w="29px" flexShrink={0}><StatusSwatch status={r} /></Box>
                  <Text flex="1" textAlign="start">{counts[r]} {WORDS[r]}</Text>
                </>
              )
              if (r !== 'in_progress' || inProgress.length === 0) return <Flex key={r} align="center" gap="2" fontSize="xs" title={STATUS_NAMES[r]}>{row}</Flex>
              // The next one after the step the map is on (or the first), so pressing again walks through them all.
              const at = map.current ? inProgress.indexOf(map.current) : -1
              const next = inProgress[(at + 1) % inProgress.length]!
              return (
                <Flex key={r} as="button" align="center" gap="2" fontSize="xs" mx="-1" px="1" py="0.5" borderRadius="md" cursor="pointer" _hover={{ bg: 'blue.subtle' }} onClick={() => map.focus(next)} title={inProgress.length > 1 ? 'Go to the next step in progress' : 'Go to the step in progress'}>
                  {row}
                  <Text color="blue.fg" fontWeight="medium">{inProgress.length > 1 && at >= 0 ? `${at + 1}/${inProgress.length} ›` : 'Go to ›'}</Text>
                </Flex>
              )
            })}
          </Grid>
          <Text fontSize="11px" color="fg.muted" mt="1.5">Mark a step by hovering it.</Text>
        </Box>
      )}
    </Box>
  )
}

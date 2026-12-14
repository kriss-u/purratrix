'use client'

import { Box, Button, Flex, Text } from '@chakra-ui/react'
import { STATUS_COLORS, type StepStatus } from '@purratrix/graph-core'
import NextLink from 'next/link'
import { StatusIcon } from '@/components/StatusIcon'

const CHOICES: { status: StepStatus; label: string }[] = [
  { status: 'in_progress', label: 'In progress' },
  { status: 'done', label: 'Done' },
  { status: 'skipped', label: 'Skip' },
]

/**
 * "Your status" in a step's drawer (hi-fi RM-02b). Pressing a choice marks the step; pressing the chosen one again clears it, and the step is "not started".
 * The first mark also makes the student's own copy of the roadmap. A visitor who is not signed in is asked to sign in instead (hi-fi RM-02).
 */
export function StepStatusPanel({ status, canTrack, signInHref, busy, onChange }: { status?: StepStatus; canTrack: boolean; signInHref: string; busy?: boolean; onChange: (status: StepStatus | null) => void }) {
  if (!canTrack) {
    return (
      <Box>
        <Text fontWeight="semibold" mb="2">Your status</Text>
        <Button asChild size="sm"><NextLink href={signInHref}>Sign in to track this step</NextLink></Button>
      </Box>
    )
  }
  return (
    <Box>
      <Text fontWeight="semibold" mb="2">Your status</Text>
      <Flex gap="2" wrap="wrap" role="group" aria-label="Your status">
        {CHOICES.map(({ status: s, label }) => {
          const on = status === s
          return (
            <Button
              key={s}
              size="sm"
              variant="outline"
              aria-pressed={on}
              disabled={busy}
              onClick={() => onChange(on ? null : s)}
              gap="2"
              style={on ? { borderColor: STATUS_COLORS[s], background: `${STATUS_COLORS[s]}1A`, borderWidth: 2 } : undefined}
            >
              <StatusIcon status={s} size={16} />
              {label}
            </Button>
          )
        })}
      </Flex>
      <Text fontSize="xs" color="fg.muted" mt="2">
        {status ? 'Press it again to clear.' : 'Not started.'} Your mark is saved on your roadmap.
      </Text>
    </Box>
  )
}

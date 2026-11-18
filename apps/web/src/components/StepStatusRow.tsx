'use client'

import { Flex, Text } from '@chakra-ui/react'
import { STATUS_COLORS, type StepStatus } from '@ecm/graph-core'
import { StatusIcon } from '@/components/StatusIcon'

const CHOICES: { status: StepStatus; label: string }[] = [
  { status: 'in_progress', label: 'In progress' },
  { status: 'done', label: 'Done' },
  { status: 'skipped', label: 'Skip' },
]

/** How wide and tall the row is (in map units), so it can sit just above a step. */
export const STATUS_ROW_WIDTH = 300
export const STATUS_ROW_HEIGHT = 34

/** The space between the row and the step's top border: the row never covers the step, so a click on the step always opens it. */
export const STATUS_ROW_GAP = 8

/**
 * The three marks in a row, just above the hovered step, drawn inside the map at the map's scale: in progress (blue), done (green) and skip (grey), each an icon with its word.
 * It is dark so it stands out on the white map. The chosen one is tinted and outlined in its colour; pressing it again clears it.
 * It stays open while the pointer is on the step or on the row; an invisible strip under it covers the gap, so moving from the step up to the row keeps it open.
 */
export function StepStatusRow({ left, top, status, onChoose, onEnter, onLeave }: { left: number; top: number; status?: StepStatus; onChoose: (status: StepStatus | null) => void; onEnter: () => void; onLeave: () => void }) {
  return (
    <Flex
      role="group"
      aria-label="Mark this step"
      position="absolute"
      zIndex="5"
      style={{ left, top, width: STATUS_ROW_WIDTH, height: STATUS_ROW_HEIGHT }}
      align="center"
      justify="center"
      gap="1"
      bg="gray.900"
      color="white"
      borderWidth="1px"
      borderColor="gray.700"
      borderRadius="full"
      boxShadow="lg"
      px="1"
      _after={{ content: '""', position: 'absolute', left: 0, right: 0, top: '100%', height: `${STATUS_ROW_GAP}px` }}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      // The row is inside the map, so its presses must not start a pan or close the row before the click lands.
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {CHOICES.map(({ status: s, label }) => {
        const on = status === s
        return (
          <Flex
            key={s}
            as="button"
            aria-pressed={on}
            title={on ? `${label} (press to clear)` : label}
            h="26px"
            px="2.5"
            gap="1.5"
            borderRadius="full"
            align="center"
            cursor="pointer"
            whiteSpace="nowrap"
            borderWidth="1.5px"
            style={{ borderColor: on ? STATUS_COLORS[s] : 'transparent', background: on ? `${STATUS_COLORS[s]}55` : undefined }}
            _hover={{ bg: 'whiteAlpha.200' }}
            onClick={(e) => {
              e.stopPropagation()
              onChoose(on ? null : s)
            }}
          >
            <StatusIcon status={s} size={16} />
            <Text fontSize="xs" fontWeight="medium">{label}</Text>
          </Flex>
        )
      })}
    </Flex>
  )
}

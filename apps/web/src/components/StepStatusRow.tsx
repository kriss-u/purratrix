'use client'

import { Flex, Text } from '@chakra-ui/react'
import { STATUS_COLORS, type StepStatus } from '@ecm/graph-core'
import { StatusIcon } from '@/components/StatusIcon'

const CHOICES: { status: StepStatus; label: string }[] = [
  { status: 'in_progress', label: 'In progress' },
  { status: 'done', label: 'Done' },
  { status: 'skipped', label: 'Skip' },
]

/** How wide and tall the row is (in map units), so it can sit across a step's top border. */
export const STATUS_ROW_WIDTH = 300
export const STATUS_ROW_HEIGHT = 34

/** How far the row dips over the step's top border; the rest of it is above the step. */
export const STATUS_ROW_OVERLAP = 8

/**
 * The three marks in a row, laid across the top border of the hovered step, drawn inside the map at the map's scale: in progress (blue), done (green) and skip (grey), each an icon with its word.
 * The chosen one is tinted and outlined in its colour; pressing it again clears it. It stays open while the pointer is on the step or on the row.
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
      bg="white"
      borderWidth="1px"
      borderColor="gray.300"
      borderRadius="full"
      boxShadow="md"
      px="1"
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
            style={{ borderColor: on ? STATUS_COLORS[s] : 'transparent', background: on ? `${STATUS_COLORS[s]}1A` : undefined }}
            _hover={{ bg: 'gray.100' }}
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

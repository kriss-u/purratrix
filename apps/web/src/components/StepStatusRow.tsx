'use client'

import { Box, Flex, Text } from '@chakra-ui/react'
import { STATUS_COLORS, type NodeSpec, type StepStatus } from '@ecm/graph-core'
import { StatusIcon } from '@/components/StatusIcon'

const CHOICES: { status: StepStatus; label: string }[] = [
  { status: 'in_progress', label: 'In progress' },
  { status: 'done', label: 'Done' },
  { status: 'skipped', label: 'Skip' },
]

/** How tall the row is (in map units), so it can sit just above a step. Its width follows its three buttons, and it is centred on the step. */
export const STATUS_ROW_HEIGHT = 26

/** The space between the row and the step's top border: the row never covers the step, so a click on the step always opens it. */
export const STATUS_ROW_GAP = 8

/**
 * The bar just above the hovered step, centred on it and drawn inside the map at the map's scale. It starts with what kind of step it is (a small square
 * in the type's own fill and border, then its name; hovering the name shows what it means), since not every reader looks at the legend. A student who can
 * mark the step also gets the three marks after it: in progress (blue), done (green) and skip (grey). The chosen one is tinted and outlined in its colour;
 * pressing it again clears it. The bar is dark so it stands out on the white map. It stays open while the pointer is on the step or on the bar; an
 * invisible strip under it covers the gap, so moving from the step up to the bar keeps it open.
 */
export function StepStatusRow({ center, top, spec, canMark, status, onChoose, onEnter, onLeave }: { center: number; top: number; spec: NodeSpec; canMark: boolean; status?: StepStatus; onChoose: (status: StepStatus | null) => void; onEnter: () => void; onLeave: () => void }) {
  return (
    <Flex
      role="group"
      aria-label={canMark ? `${spec.name}: mark this step` : spec.name}
      position="absolute"
      zIndex="5"
      style={{ left: center, top, height: STATUS_ROW_HEIGHT, transform: 'translateX(-50%)' }}
      align="center"
      justify="center"
      gap="0.5"
      whiteSpace="nowrap"
      bg="gray.900"
      color="white"
      borderWidth="1px"
      borderColor="gray.700"
      borderRadius="full"
      boxShadow="md"
      px="0.5"
      _after={{ content: '""', position: 'absolute', left: 0, right: 0, top: '100%', height: `${STATUS_ROW_GAP}px` }}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      // The row is inside the map, so its presses must not start a pan or close the row before the click lands.
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <Flex align="center" gap="1.5" px="2" h="20px" title={spec.meaning} cursor="help">
        <Box
          w="10px"
          h="10px"
          flexShrink={0}
          borderRadius={spec.shape === 'pill' ? 'full' : '2px'}
          borderWidth="1.5px"
          borderStyle={spec.shape === 'dashed_box' ? 'dashed' : 'solid'}
          outline="1px solid"
          outlineColor="whiteAlpha.500"
          style={{ background: spec.fill === 'transparent' ? 'transparent' : spec.fill, borderColor: spec.border }}
          aria-hidden
        />
        <Text fontSize="11px" fontWeight="semibold" lineHeight="1">{spec.name}</Text>
      </Flex>
      {canMark && <Box w="1px" h="14px" bg="whiteAlpha.400" mx="0.5" aria-hidden />}
      {canMark && CHOICES.map(({ status: s, label }) => {
        const on = status === s
        return (
          <Flex
            key={s}
            as="button"
            aria-pressed={on}
            title={on ? `${label} (press to clear)` : label}
            h="20px"
            px="2"
            gap="1"
            borderRadius="full"
            align="center"
            cursor="pointer"
            whiteSpace="nowrap"
            borderWidth="1px"
            style={{ borderColor: on ? STATUS_COLORS[s] : 'transparent', background: on ? `${STATUS_COLORS[s]}55` : undefined }}
            _hover={{ bg: 'whiteAlpha.200' }}
            onClick={(e) => {
              e.stopPropagation()
              onChoose(on ? null : s)
            }}
          >
            <StatusIcon status={s} size={12} />
            <Text fontSize="11px" fontWeight="medium" lineHeight="1">{label}</Text>
          </Flex>
        )
      })}
    </Flex>
  )
}

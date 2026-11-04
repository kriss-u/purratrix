import { Box, Button, Flex, Text } from '@chakra-ui/react'
import type { Registry } from '@ecm/graph-core'
import { Swatch } from '../../Legend'
import { defaultSize } from '../convert'
import type { DropHint } from '../dropHint'
import { STAGE_KEY } from '../editorConstants'
import type { LineKind } from '../editorTypes'
import { Keycap } from './Keycap'

/** Shown only while you are picking, because you asked to: it is never shown on its own, since the roadmap may still be a work in progress. */
export function PickBanner({ pick, onCancel }: { pick: LineKind; onCancel: () => void }) {
  return (
    <Flex
      position="absolute"
      top="3"
      left="50%"
      transform="translateX(-50%)"
      zIndex={6}
      align="center"
      gap="3"
      maxW="90%"
      px="4"
      py="2.5"
      bg="bg.panel"
      borderWidth="1px"
      borderColor="blue.500"
      borderRadius="lg"
      boxShadow="lg"
      role="status"
    >
      <Box w="2" h="2" borderRadius="full" bg="blue.500" flexShrink={0} />
      <Text fontSize="sm" fontWeight="medium">
        {pick === 'startLine' ? 'Click the step where the route starts.' : 'Click the step where the route ends.'}
      </Text>
      <Button size="xs" variant="outline" onClick={onCancel}>Cancel</Button>
    </Flex>
  )
}

/** Start and end lines are not connectors, so the spot a stage would glue to is marked here. */
export function GlueMarker({ point, vx, vy, zoom }: { point: { x: number; y: number }; vx: number; vy: number; zoom: number }) {
  return (
    <Box
      position="absolute"
      left={`${point.x * zoom + vx}px`}
      top={`${point.y * zoom + vy}px`}
      w="10px"
      h="10px"
      transform="translate(-50%, -50%)"
      bg="white"
      borderWidth="2px"
      borderColor="blue.600"
      borderRadius="full"
      zIndex={7}
      pointerEvents="none"
    />
  )
}

/** The short message beside whatever a dragged item would attach to. */
export function DropHintBubble({ hint, vx, vy, zoom, isMac }: { hint: DropHint; vx: number; vy: number; zoom: number; isMac: boolean }) {
  return (
    <Box
      position="absolute"
      left={`${hint.x * zoom + vx}px`}
      top={`${hint.y * zoom + vy}px`}
      transform="translate(-50%, calc(-100% - 12px))"
      zIndex={7}
      pointerEvents="none"
      px="2.5"
      py="1"
      bg="blue.600"
      color="white"
      fontSize="xs"
      fontWeight="semibold"
      borderRadius="md"
      boxShadow="lg"
      whiteSpace="nowrap"
      role="status"
    >
      {hint.before ? (
        <Flex align="center" gap="1.5">
          <span>{hint.before}</span>
          <Keycap mac={isMac} />
          <span>{hint.text}</span>
        </Flex>
      ) : (
        hint.text
      )}
    </Box>
  )
}

/** The preview that follows the cursor while a palette item is armed. */
export function ArmedGhost({ armed, ghost, zoom, registry, size }: { armed: string; ghost: { x: number; y: number }; zoom: number; registry: Registry; size: { w: number; h: number } | null }) {
  const isStage = armed === STAGE_KEY
  return (
    <Box
      position="absolute"
      left={`${ghost.x}px`}
      top={`${ghost.y}px`}
      transform={isStage ? `translate(-50%, 0) scale(${zoom})` : `translate(-50%, -50%) scale(${zoom})`}
      transformOrigin={isStage ? 'top center' : 'center'}
      opacity={0.75}
      pointerEvents="none"
      zIndex={6}
    >
      {isStage ? (
        <Flex direction="column" align="center" gap="1">
          <Box w="4px" h="64px" bg="black" />
          <Text fontSize="sm" fontWeight="semibold">New stage</Text>
        </Flex>
      ) : registry.nodes[armed] ? (
        <Swatch spec={registry.nodes[armed]} label={registry.nodes[armed].name} size={size ?? { w: defaultSize(armed)[0], h: defaultSize(armed)[1] }} />
      ) : null}
    </Box>
  )
}

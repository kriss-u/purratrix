import { Box, Button, Flex, Text } from '@chakra-ui/react'
import { useReactFlow } from '@xyflow/react'
import { useEffect, useState } from 'react'
import type { FlowNode } from '../convert'
import { previewPath } from '../layout'
import type { Registry } from '@purratrix/graph-core'
import { Swatch } from '../../Legend'
import { defaultSize } from '../convert'
import type { DropHint } from '../dropHint'
import { STAGE_KEY } from '../editorConstants'
import type { LineKind, Side } from '../editorTypes'
import { Keycap } from './Keycap'

/** The look of a message card: dark, with white text, so it stands out on the white graph. Notices, warnings and the start and end prompt all use it (a warning is amber). */
const INFO_CARD = {
  bg: 'gray.900',
  color: 'white',
  borderWidth: '1px',
  borderLeftWidth: '5px',
  borderColor: 'gray.700',
  borderLeftColor: 'whiteAlpha.800',
  borderRadius: 'lg',
  boxShadow: 'xl',
} as const

function InfoIcon({ warn }: { warn?: boolean }) {
  return (
    <Box flexShrink={0} color={warn ? 'orange.600' : 'whiteAlpha.900'}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {warn ? (
          <>
            <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
            <path d="M12 9v4M12 17h.01" />
          </>
        ) : (
          <>
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4M12 8h.01" />
          </>
        )}
      </svg>
    </Box>
  )
}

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
      maxW="min(90%, 560px)"
      pl="4"
      pr="2"
      py="3"
      {...INFO_CARD}
      role="status"
    >
      <InfoIcon />
      <Text fontSize="md" lineHeight="1.45" fontWeight="medium">
        {pick === 'startLine' ? 'Click the step where the route starts.' : 'Click the step where the route ends.'}
      </Text>
      <Button size="xs" variant="outline" color="inherit" borderColor="whiteAlpha.500" _hover={{ bg: 'whiteAlpha.200' }} onClick={onCancel}>Cancel</Button>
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

/** How long a shortcut label ("Hand tool") stays on the canvas, fade in and out included. */
export const FLASH_MS = 2000
/** How long a notice stays on the canvas before it goes away by itself. */
export const NOTICE_MS = 9000
/** The fade-out at the end of either; it must match canvas-msg-out in editor.css. */
const MSG_FADE_OUT_MS = 250

/**
 * A message floating in the middle of the graph, for a rule the author has just run into (`info`) or something that needs fixing (`warning`). It is larger than the
 * shortcut labels and tinted, so it stands out from the white graph and from the other floating cards. It goes away by itself, or with the button.
 */
export function CanvasNotice({ text, tone = 'info', onClose }: { text: string; tone?: 'info' | 'warning'; onClose: () => void }) {
  const warn = tone === 'warning'
  return (
    <Flex
      className="canvas-msg"
      position="absolute"
      top="50%"
      left="50%"
      transform="translate(-50%, -50%)"
      zIndex={8}
      align="flex-start"
      gap="3"
      maxW="min(90%, 560px)"
      pl="4"
      pr="2"
      py="3.5"
      {...(warn ? { ...INFO_CARD, bg: 'orange.50', color: 'orange.900', borderColor: 'orange.400', borderLeftColor: 'orange.500' } : INFO_CARD)}
      style={{ '--msg-out-at': `${NOTICE_MS - MSG_FADE_OUT_MS}ms` } as React.CSSProperties}
      role={warn ? 'alert' : 'status'}
    >
      <Box mt="0.5"><InfoIcon warn={warn} /></Box>
      <Text fontSize="md" lineHeight="1.45" fontWeight="medium">{text}</Text>
      <Button size="xs" variant="ghost" color="inherit" _hover={{ bg: warn ? 'blackAlpha.100' : 'whiteAlpha.200' }} aria-label="Dismiss" onClick={onClose}>×</Button>
    </Flex>
  )
}

/** A brief label that confirms a keyboard shortcut ("Hand tool"), floating in the middle of the canvas, where the eyes are when a key is pressed. It is not interactive and goes away on its own. */
export function ShortcutFlash({ text }: { text: string }) {
  return (
    <Box
      className="canvas-msg"
      style={{ '--msg-out-at': `${FLASH_MS - MSG_FADE_OUT_MS}ms` } as React.CSSProperties}
      position="absolute"
      top="50%"
      left="50%"
      transform="translate(-50%, -50%)"
      zIndex={8}
      px="6"
      py="3"
      bg="gray.900"
      color="white"
      fontSize="lg"
      fontWeight="semibold"
      borderRadius="full"
      boxShadow="lg"
      pointerEvents="none"
      whiteSpace="nowrap"
      role="status"
    >
      {text}
    </Box>
  )
}

/** How a line being drawn looks: the same colour, width and dashes the finished connector will have, or (when its type is chosen from the steps) a plain thin line. */
export type DrawStyle = { stroke: string; strokeWidth: number; strokeDasharray?: string }

/** A connector being drawn, in the connector's own look. `path` is in canvas coordinates, so it sits under the viewport's pan and zoom like a finished one. */
export function PreviewLine({ path, style, inViewport }: { path: string; style: DrawStyle; /** True when already drawn inside React Flow's viewport (its own connection line), so no pan and zoom is added. */ inViewport?: boolean }) {
  const { getViewport } = useReactFlow()
  const { x, y, zoom } = getViewport()
  return (
    <g transform={inViewport ? undefined : `translate(${x} ${y}) scale(${zoom})`}>
      <path d={path} fill="none" strokeLinecap="round" strokeLinejoin="round" {...style} />
    </g>
  )
}

/**
 * The line from a connection point that was clicked to the pointer, for a connector that waits for its second click. (React Flow draws a line only while a
 * connection is dragged, not while it waits for a click.) It is routed as a finished connector would be, around the steps in between.
 */
export function ClickConnectLine({ nodes, from, overId, style }: { nodes: FlowNode[]; from: { nodeId: string; handleId: string }; overId: string | null; style: DrawStyle }) {
  const rf = useReactFlow()
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)
  useEffect(() => {
    const onMove = (e: PointerEvent) => setPointer(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [rf])
  const path = pointer ? previewPath(nodes, from.nodeId, from.handleId as Side, pointer, overId) : null
  if (!path) return null
  return (
    <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 6 }} aria-hidden>
      <PreviewLine path={path} style={style} />
    </svg>
  )
}

/** What waits on screen after a leader key: the keys pressed so far, and every key that can follow it. Esc cancels. */
export function LeaderHint({ leader, title, options }: { leader: string; title: string; options: { shortcut: string; name: string }[] }) {
  const cap = (k: string) => (
    <Box as="kbd" display="inline-flex" alignItems="center" justifyContent="center" minW="6" h="6" px="1.5" fontSize="xs" fontFamily="inherit" fontWeight="semibold" bg="whiteAlpha.200" color="white" borderWidth="1px" borderColor="whiteAlpha.400" borderBottomWidth="2px" borderRadius="sm">
      {k}
    </Box>
  )
  return (
    <Box position="absolute" top="50%" left="50%" transform="translate(-50%, -50%)" zIndex={8} minW="64" maxW="min(90%, 380px)" px="5" py="4" bg="gray.900" color="white" borderWidth="1px" borderColor="gray.600" borderRadius="lg" boxShadow="2xl" pointerEvents="none" role="status">
      <Flex align="center" gap="2" mb={options.length ? '2' : '0'}>
        {cap(leader)}
        <Text fontSize="md" fontWeight="semibold">{title}: press a key</Text>
      </Flex>
      {options.length ? (
        <Box>
          {options.map((o) => (
            <Flex key={o.shortcut} align="center" gap="2" py="0.5">
              {cap(o.shortcut)}
              <Text fontSize="md">{o.name}</Text>
            </Flex>
          ))}
        </Box>
      ) : (
        <Text fontSize="sm" color="whiteAlpha.700">Nothing has a key yet.</Text>
      )}
      <Text fontSize="xs" color="whiteAlpha.700" mt="2">Esc cancels</Text>
    </Box>
  )
}

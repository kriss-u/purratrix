'use client'

import { Badge, Box, Button, CloseButton, Drawer, Flex, Link, Portal, Stack, Text } from '@chakra-ui/react'
import { renderRoadmapSvg, type CompiledGraph, type CompiledNode, type Registry } from '@ecm/graph-core'
import { useMeasureVersion } from '@/lib/measure'
import { Markdown } from './Markdown'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

type View = { x: number; y: number; k: number }

const MIN_ZOOM = 0.05
const MAX_ZOOM = 3

/**
 * A dot grid that moves and scales with the map, so the canvas looks endless in every direction. It fades out when zoomed so far
 * out that the dots would blur together.
 */
function gridStyle(v: View): React.CSSProperties {
  const gap = 20 * v.k
  if (gap < 6) return {}
  return { backgroundImage: 'radial-gradient(#ebebee 1px, transparent 1px)', backgroundSize: `${gap}px ${gap}px`, backgroundPosition: `${v.x}px ${v.y}px` }
}

/**
 * Shows the roadmap SVG with pan and zoom, and opens a drawer with step details when a node is clicked or activated by keyboard.
 * Drag to pan, Ctrl/Cmd + scroll or pinch to zoom, and use the buttons for zoom in, out and fit. Plain scrolling still scrolls the page.
 */
export function RoadmapViewer({ graph, registry, height = 'min(75vh, 900px)', refit = 0, controls, portalContainer }: { graph: CompiledGraph; registry: Registry; height?: string; refit?: number; controls?: React.ReactNode; portalContainer?: React.RefObject<HTMLElement | null> }) {
  const [selected, setSelected] = useState<CompiledNode | null>(null)
  const measured = useMeasureVersion()
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `measured` redraws the map once the real font is measuring text
  const svg = useMemo(() => renderRoadmapSvg(graph, registry), [graph, registry, measured])
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph])
  const frame = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ moved: number; pinch?: number }>({ moved: 0 })

  /** Zooms by a factor around a point given in frame coordinates, so the point under the cursor stays put. */
  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    setView((v) => {
      const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.k * factor))
      const f = k / v.k
      return { k, x: px - (px - v.x) * f, y: py - (py - v.y) * f }
    })
  }, [])

  /** Fits the whole roadmap in the frame (never larger than actual size), or just its width. */
  const fit = useCallback((wholeMap: boolean) => {
    const el = frame.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    const k = Math.min(1, width / graph.width, wholeMap ? height / graph.height : Infinity)
    setView({ k, x: (width - graph.width * k) / 2, y: wholeMap ? (height - graph.height * k) / 2 : 0 })
  }, [graph])

  // The map is fitted once. When the graph changes later (a live draft preview refreshing), the reader's pan and zoom stay as they are.
  const fitted = useRef(false)
  useEffect(() => {
    if (!fitted.current) {
      fitted.current = true
      fit(true)
    }
    const el = frame.current
    if (!el) return
    // The wheel listener must be non-passive so Ctrl/Cmd + scroll zooms the map instead of the whole page.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [fit, zoomAt])

  // Fits the whole map again whenever `refit` changes, for when the space it has been given changes (full screen on or off).
  useEffect(() => {
    if (refit > 0) fit(true)
  }, [refit, fit])

  const onPointerDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) gesture.current = { moved: 0 }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    const cur = { x: e.clientX, y: e.clientY }
    pointers.current.set(e.pointerId, cur)
    const pts = [...pointers.current.values()]
    if (pts.length >= 2) {
      // Two fingers: zoom with the change in distance, and pan with the movement of their midpoint.
      const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y)
      const r = frame.current!.getBoundingClientRect()
      if (gesture.current.pinch) zoomAt(dist / gesture.current.pinch, (pts[0]!.x + pts[1]!.x) / 2 - r.left, (pts[0]!.y + pts[1]!.y) / 2 - r.top)
      gesture.current = { moved: 99, pinch: dist }
      return
    }
    gesture.current.moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y)
    if (gesture.current.moved > 4) {
      frame.current?.setPointerCapture(e.pointerId)
      setView((v) => ({ ...v, x: v.x + cur.x - prev.x, y: v.y + cur.y - prev.y }))
    }
  }
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) gesture.current.pinch = undefined
  }

  /**
   * Finds the node under an event target and selects it. Group containers without details are ignored.
   */
  function pick(target: EventTarget | null) {
    const el = (target as Element | null)?.closest('[data-node-id]')
    const node = el ? byId.get(el.getAttribute('data-node-id') ?? '') : undefined
    if (node && registry.nodes[node.typeKey]?.shape !== 'group') setSelected(node)
  }

  return (
    <>
      <Box position="relative">
        <Box
          ref={frame}
          overflow="hidden"
          h={height}
          cursor="grab"
          userSelect="none"
          bg="#fafafa"
          style={gridStyle(view)}
          css={{ touchAction: 'pan-y' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClick={(e) => {
            // A drag that ends over a step is not a click on it.
            if (gesture.current.moved <= 4) pick(e.target)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') pick(e.target)
          }}
        >
          <Box
            style={{ width: graph.width, height: graph.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, transformOrigin: '0 0' }}
            css={{ '& svg': { display: 'block', overflow: 'visible' }, '& svg text': { textRendering: 'geometricPrecision', fontFamily: 'var(--font-plex), \'IBM Plex Sans\', system-ui, sans-serif' }, '& .rm-node': { cursor: 'pointer', outline: 'none' }, '& .rm-node:focus-visible rect': { stroke: '#2563EB', strokeWidth: 3 } }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </Box>
        <Flex position="absolute" bottom="3" right="3" gap="0.5" p="0.5" bg="white" borderWidth="1px" borderColor="border.muted" borderRadius="lg" boxShadow="md" role="toolbar" aria-label="Map zoom">
          <Button size="xs" variant="ghost" aria-label="Zoom out" onClick={() => { const r = frame.current!.getBoundingClientRect(); zoomAt(1 / 1.25, r.width / 2, r.height / 2) }}>-</Button>
          <Text fontSize="xs" fontWeight="medium" minW="10" textAlign="center" alignSelf="center">{Math.round(view.k * 100)}%</Text>
          <Button size="xs" variant="ghost" aria-label="Zoom in" onClick={() => { const r = frame.current!.getBoundingClientRect(); zoomAt(1.25, r.width / 2, r.height / 2) }}>+</Button>
          <Button size="xs" variant="ghost" onClick={() => fit(true)}>Fit</Button>
          {controls}
        </Flex>
      </Box>
      <Drawer.Root open={!!selected} onOpenChange={(e) => !e.open && setSelected(null)} placement="end" size="md">
        {/* In full screen only the full screen element shows, so the drawer opens inside it when given a container. */}
        <Portal container={portalContainer}>
          <Drawer.Backdrop />
          <Drawer.Positioner>
            <Drawer.Content>
              <Drawer.Header>
                <Drawer.Title fontSize="xl">{selected?.title}</Drawer.Title>
              </Drawer.Header>
              <Drawer.Body>
                {selected && (
                  <Stack gap="5">
                    <Box display="flex" gap="2" flexWrap="wrap">
                      <Badge variant="outline" colorPalette="gray">
                        {selected.requirement === 'required' ? 'Required' : 'Some applicants only'}
                      </Badge>
                      {selected.deadline && <Badge bg="black" color="white">Deadline {selected.deadline.label}</Badge>}
                    </Box>
                    {selected.conditionText && <Text fontWeight="medium">{selected.conditionText}</Text>}
                    {selected.details.trim() && <Markdown>{selected.details}</Markdown>}
                    {!selected.details.trim() && selected.links.length === 0 && <Text color="gray.600">There is nothing to display here.</Text>}
                    {selected.links.length > 0 && (
                      <Box>
                        <Text fontWeight="semibold" mb="1">Official links</Text>
                        <Stack gap="1">
                          {selected.links.map((l) => (
                            <Link key={l.url} href={l.url} target="_blank" rel="noreferrer" textDecoration="underline">
                              {l.label}
                            </Link>
                          ))}
                        </Stack>
                      </Box>
                    )}
                    {selected.checkedOn && <Text fontSize="sm" color="gray.600">Last checked {selected.checkedOn}</Text>}
                  </Stack>
                )}
              </Drawer.Body>
              <Drawer.CloseTrigger asChild>
                <CloseButton size="sm" position="absolute" top="3" insetEnd="3" aria-label="Close" />
              </Drawer.CloseTrigger>
            </Drawer.Content>
          </Drawer.Positioner>
        </Portal>
      </Drawer.Root>
    </>
  )
}

'use client'

import { Box, Button, Flex, Menu, Portal, Text } from '@chakra-ui/react'
import { DENSITIES, type CompiledGraph, type Density, type Registry } from '@ecm/graph-core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { relayoutGraph } from '@/lib/relayout'
import { ExportDialog } from '@/components/ExportDialog'
import { Legend } from '@/components/Legend'
import { RoadmapViewer } from '@/components/RoadmapViewer'

const HEIGHT = 'min(75vh, 900px)'

/** The ways a reader can space the map: as the editors drew it, or one of the density presets. */
const SPACING: [string, string, string][] = [['designed', 'As designed', 'The spacing the editors chose'], ...DENSITIES.map((d): [string, string, string] => [d.key, d.name, d.hint])]

function ChevronDown() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

/** Arrows pointing out to the corners (to enter full screen) or in (to leave it). */
function FullscreenIcon({ on }: { on: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {on ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
    </svg>
  )
}

/**
 * The graph and its legend as one piece. They share a single rounded container: the map fills all of it except a strip on the right, which holds
 * the legend. The map is panned and zoomed only within its own area, so its fit leaves the legend's strip out and nothing can slide under the legend,
 * and the legend stays the same size however far the map is zoomed. On a narrow screen the strip becomes a section under the map.
 * A button at the end of the map's controls puts the whole piece (map and legend) on the full screen, so nothing else on the page is in the way; Escape or the same button leaves it.
 */
export function RoadmapGraphPanel({ graph: designed, registry, height = HEIGHT, title = 'roadmap' }: { graph: CompiledGraph; registry: Registry; height?: string; title?: string }) {
  // How roomy the map is: as the editors drew it, or laid out again for one of the density presets. Readers choose; nothing is saved.
  const [spacing, setSpacing] = useState<'designed' | Density>('designed')
  const graph = useMemo(() => (spacing === 'designed' ? designed : relayoutGraph(designed, registry, spacing)), [designed, registry, spacing])
  const panel = useRef<HTMLDivElement>(null)
  const [exporting, setExporting] = useState(false)
  // What is exported is the map as it is shown, with the spacing the reader chose.
  const getGraph = useCallback(() => graph, [graph])
  const [full, setFull] = useState(false)
  // Bumped when the room for the map changes, so it fits itself to the new size.
  const [refit, setRefit] = useState(0)
  // Only known in the browser, so the button appears after the page has loaded.
  const [canFullscreen, setCanFullscreen] = useState(false)
  useEffect(() => setCanFullscreen(!!document.documentElement.requestFullscreen), [])

  useEffect(() => {
    const onChange = () => {
      setFull(document.fullscreenElement === panel.current)
      // The browser finishes resizing a moment later.
      setTimeout(() => setRefit((n) => n + 1), 120)
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void panel.current?.requestFullscreen?.()
  }
  const h = full ? '100vh' : height

  return (
    <Flex ref={panel} direction={{ base: 'column', lg: 'row' }} borderRadius={full ? '0' : 'xl'} overflow="hidden" borderWidth={full ? '0' : '1px'} borderColor="border.muted" bg="white" minW="0">
      <Box flex="1" minW="0" position="relative">
        <RoadmapViewer
          graph={graph}
          registry={registry}
          height={h}
          refit={refit}
          portalContainer={panel}
          // The full screen button is the last of the map's controls, after the zoom buttons.
          controls={
            <>
              <Menu.Root
                positioning={{ placement: 'top-end' }}
                onSelect={(d) => {
                  setSpacing(d.value as 'designed' | Density)
                  // The map is a different size now, so it fits itself to the room again.
                  setTimeout(() => setRefit((n) => n + 1), 0)
                }}
              >
                <Menu.Trigger asChild>
                  <Button size="xs" variant="ghost" aria-label="Map spacing" title="How roomy the map is">
                    {SPACING.find(([k]) => k === spacing)![1]}
                    <ChevronDown />
                  </Button>
                </Menu.Trigger>
                {/* In the full screen view, only what is inside the panel shows, so the menu opens inside it. */}
                <Portal container={panel}>
                  <Menu.Positioner>
                    <Menu.Content minW="40">
                      {SPACING.map(([key, name, hint]) => (
                        <Menu.Item key={key} value={key}>
                          <Box w="3" fontSize="xs">{spacing === key ? '✓' : ''}</Box>
                          <Box>
                            <Text fontSize="sm">{name}</Text>
                            <Text fontSize="xs" color="fg.muted">{hint}</Text>
                          </Box>
                        </Menu.Item>
                      ))}
                    </Menu.Content>
                  </Menu.Positioner>
                </Portal>
              </Menu.Root>
              <Button size="xs" variant="ghost" onClick={() => setExporting(true)} aria-label="Export the map" title="Download or copy the map as PNG, JPEG, SVG or PDF">Export</Button>
              {canFullscreen && (
                <Button size="xs" variant="ghost" onClick={toggle} aria-pressed={full} aria-label={full ? 'Exit full screen' : 'Full screen'} title={full ? 'Exit full screen (Esc)' : 'Full screen'}>
                  <FullscreenIcon on={full} />
                </Button>
              )}
            </>
          }
        />
      </Box>
      <Box w={{ base: 'full', lg: '280px' }} flexShrink={0} borderTopWidth={{ base: '1px', lg: '0' }} borderLeftWidth={{ base: '0', lg: '1px' }} borderColor="border.muted" h={{ lg: h }} overflowY={{ lg: 'auto' }} p="4">
        <Text fontWeight="semibold" mb="3">Legend</Text>
        <Legend registry={registry} bare />
      </Box>
      <ExportDialog open={exporting} onClose={() => setExporting(false)} getGraph={getGraph} registry={registry} title={title} container={panel} />
    </Flex>
  )
}

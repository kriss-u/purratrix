'use client'

import { Box, Flex, Menu, Portal, Skeleton, Stack, Text } from '@chakra-ui/react'
import { DENSITIES, type CompiledGraph, type Density, type Registry } from '@purratrix/graph-core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { relayoutGraph } from '@/lib/relayout'
import { hint, isMacNow, matches } from '@/lib/shortcuts'
import { ExportDialog } from '@/components/ExportDialog'
import { ShortcutsDialog } from '@/components/ShortcutsDialog'
import { Legend } from '@/components/Legend'
import { RoadmapViewer } from '@/components/RoadmapViewer'
import { ArrangeIcon, BalancedIcon, CompactIcon, ComfortableIcon, DownloadIcon, FullscreenOffIcon, FullscreenOnIcon } from '@/components/editor/icons'
import { ToolButton } from '@/components/editor/parts/ToolButton'

// The page chrome (top bar, title row, footer) takes about 160px; the map and legend get the rest of the screen.
const HEIGHT = 'max(480px, calc(100dvh - 160px))'

/** The ways a reader can space the map: as the editors drew it, or one of the density presets. */
const SPACING: [string, string, string][] = [['designed', 'As designed', 'The spacing the editors chose'], ...DENSITIES.map((d): [string, string, string] => [d.key, d.name, d.hint])]

const SPACING_ICON: Record<string, React.ReactNode> = { designed: <ArrangeIcon />, compact: <CompactIcon />, balanced: <BalancedIcon />, comfortable: <ComfortableIcon /> }

/**
 * The graph and its legend as one piece. They share a single rounded container: the map fills all of it except a strip on the right, which holds
 * the legend. The map is panned and zoomed only within its own area, so its fit leaves the legend's strip out and nothing can slide under the legend,
 * and the legend stays the same size however far the map is zoomed. On a narrow screen the strip becomes a section under the map.
 * A button at the end of the map's controls puts the whole piece (map and legend) on the full screen, so nothing else on the page is in the way; Escape or the same button leaves it.
 */
export function RoadmapGraphPanel({ graph: designed, registry, view, stepExtra, statusMenu, aside, mapPanel, height = HEIGHT, title = 'roadmap' }: { graph: CompiledGraph; registry: Registry; view?: { dim?: ReadonlySet<string>; hide?: ReadonlySet<string>; status?: ReadonlyMap<string, import('@purratrix/graph-core').StepStatus> }; aside?: React.ReactNode; /** Shown on the map itself, top left (the student's progress). */ mapPanel?: import('react').ComponentProps<typeof RoadmapViewer>['mapPanel']; statusMenu?: import('react').ComponentProps<typeof RoadmapViewer>['statusMenu']; stepExtra?: (node: import('@purratrix/graph-core').CompiledNode) => React.ReactNode; height?: string; title?: string }) {
  // How roomy the map is: as the editors drew it, or laid out again for one of the density presets. Readers choose; nothing is saved.
  const [spacing, setSpacing] = useState<'designed' | Density>('designed')
  const graph = useMemo(() => (spacing === 'designed' ? designed : relayoutGraph(designed, registry, spacing)), [designed, registry, spacing])
  const panel = useRef<HTMLDivElement>(null)
  const [exporting, setExporting] = useState(false)
  const [shortcuts, setShortcuts] = useState(false)
  const [isMac, setIsMac] = useState(false)
  useEffect(() => setIsMac(/Mac|iPhone|iPad/.test(navigator.platform)), [])
  // What is exported is the map as it is shown, with the spacing the reader chose.
  const getGraph = useCallback(() => graph, [graph])
  const [full, setFull] = useState(false)
  // The map is drawn once the font is in and the frame is measured. Until then the legend beside it is a placeholder too, so the whole panel appears together.
  const [ready, setReady] = useState(false)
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
  // ? opens the list of keyboard shortcuts (left alone in text fields and dialogs).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!matches(e, 'help.viewer', isMacNow()) || e.defaultPrevented) return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      e.preventDefault()
      setShortcuts(true)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // F turns full screen on and off (ignored in text fields, with modifier keys, and where the browser has no full screen).
  useEffect(() => {
    if (!canFullscreen) return
    const onKey = (e: KeyboardEvent) => {
      if (!matches(e, 'fullscreen', isMacNow()) || e.defaultPrevented) return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      e.preventDefault()
      if (document.fullscreenElement) void document.exitFullscreen()
      else void panel.current?.requestFullscreen?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [canFullscreen])
  const h = full ? '100vh' : height

  return (
    <Flex ref={panel} direction={{ base: 'column', lg: 'row' }} borderRadius="0" overflow="hidden" borderTopWidth={full ? '0' : '1px'} borderColor="border.muted" bg="white" minW="0">
      <Box flex="1" minW="0" position="relative">
        <RoadmapViewer
          graph={graph}
          registry={registry}
          view={view}
          stepExtra={stepExtra}
          statusMenu={statusMenu}
          mapPanel={mapPanel}
          height={h}
          refit={refit}
          onReady={() => setReady(true)}
          portalContainer={panel}
          // One-off actions (spacing, export, full screen) sit together at the top right.
          topControls={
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
                  <ToolButton label={`Map spacing: ${SPACING.find(([k]) => k === spacing)![1]}`}>{SPACING_ICON[spacing]}</ToolButton>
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
              <ToolButton label="Export the map (PNG, JPEG, SVG or PDF)" onClick={() => setExporting(true)}><DownloadIcon /></ToolButton>
              {canFullscreen && (
                <ToolButton label={full ? 'Exit full screen (F or Esc)' : hint('fullscreen', isMac, 'Full screen')} onClick={toggle} active={full}>
                  {full ? <FullscreenOffIcon /> : <FullscreenOnIcon />}
                </ToolButton>
              )}
              <ToolButton label={hint('help.viewer', isMac, 'Keyboard shortcuts')} onClick={() => setShortcuts(true)}><Text fontSize="sm" fontWeight="semibold" lineHeight="1">?</Text></ToolButton>
            </>
          }
        />
      </Box>
      <Box w={{ base: 'full', lg: '280px' }} flexShrink={0} borderTopWidth={{ base: '1px', lg: '0' }} borderLeftWidth={{ base: '0', lg: '1px' }} borderColor="border.muted" h={{ lg: h }} overflowY={{ lg: 'auto' }} p="4">
        {aside}
        <Text fontWeight="semibold" mb="3">Legend</Text>
        {ready ? (
          <Legend registry={registry} bare />
        ) : (
          <Stack gap="3.5" aria-busy="true" aria-label="Loading the legend">
            {Array.from({ length: 12 }, (_, i) => (
              <Flex key={i} align="center" gap="3">
                <Skeleton h="6" w="12" borderRadius="md" flexShrink={0} />
                <Skeleton h="3" flex="1" maxW={`${70 - (i % 3) * 15}%`} />
              </Flex>
            ))}
          </Stack>
        )}
      </Box>
      <ExportDialog open={exporting} onClose={() => setExporting(false)} getGraph={getGraph} registry={registry} title={title} container={panel} />
      <ShortcutsDialog open={shortcuts} onClose={() => setShortcuts(false)} isMac={isMac} mode="viewer" container={panel} />
    </Flex>
  )
}

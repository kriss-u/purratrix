'use client'

import { Badge, Box, CloseButton, Drawer, Flex, Link, Portal, Separator, Skeleton, Stack, Text } from '@chakra-ui/react'
import { renderRoadmapSvg, type CompiledGraph, type CompiledNode, type Registry, type StepStatus, type Point } from '@purratrix/graph-core'
import { useMeasureVersion } from '@/lib/measure'
import { isMacNow, matches } from '@/lib/shortcuts'
import { Markdown } from './Markdown'
import { StepStatusRow, STATUS_ROW_GAP, STATUS_ROW_HEIGHT } from './StepStatusRow'

/** Below this zoom the hover row would be too small to use, so it is not shown. */
const MIN_MENU_ZOOM = 0.5
import { RoadmapSkeleton } from './RoadmapSkeleton'
import { CalendarIcon, ChevronDownIcon, FirstStepIcon, FitIcon, LastStepIcon, MinusIcon, NextStepIcon, PlusIcon, PrevStepIcon } from './editor/icons'
import { ToolButton } from './editor/parts/ToolButton'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

type View = { x: number; y: number; k: number }

const MIN_ZOOM = 0.05
const MAX_ZOOM = 3

/** The look shared by the floating control groups. */
const PILL = {
  gap: '0.5',
  p: '0.5',
  bg: 'bg.panel/75',
  backdropFilter: 'blur(8px)',
  borderWidth: '1px',
  borderColor: 'border.muted',
  borderRadius: 'lg',
  boxShadow: 'md',
} as const

/**
 * A dot grid that moves and scales with the map, so the canvas looks endless in every direction. It fades out when zoomed so far
 * out that the dots would blur together.
 */
function gridStyle(v: View): React.CSSProperties {
  const gap = 20 * v.k
  if (gap < 6) return {}
  return { backgroundImage: 'radial-gradient(#ebebee 1px, transparent 1px)', backgroundSize: `${gap}px ${gap}px`, backgroundPosition: `${v.x}px ${v.y}px` }
}

/** What a panel on the map can do with it: move the map to a step (it is outlined as the current step), and know which step that is. */
export type MapControls = {
  /** Moves the map to a step and outlines it. */
  focus: (id: string) => void
  /** The step outlined now, if any. */
  current: string | null
}

/**
 * Shows the roadmap SVG with pan and zoom, and opens a drawer with step details when a node is clicked or activated by keyboard.
 * Drag to pan, Ctrl/Cmd + scroll or pinch to zoom, and use the buttons for zoom in, out and fit. Moving around (steps, zoom, fit) is at the bottom right; `topControls` holds the one-off actions (spacing, export, full screen) at the top right. Plain scrolling still scrolls the page.
 */
export function RoadmapViewer({ graph, registry, view: personal, stepExtra, statusMenu, height = 'min(75vh, 900px)', refit = 0, topControls, mapPanel, portalContainer, onReady }: { graph: CompiledGraph; registry: Registry; view?: { dim?: ReadonlySet<string>; hide?: ReadonlySet<string>; status?: ReadonlyMap<string, import('@purratrix/graph-core').StepStatus>; marks?: ReadonlyMap<string, import('@purratrix/graph-core').ChangeMark> }; stepExtra?: (node: CompiledNode) => React.ReactNode; statusMenu?: { enabled: (node: CompiledNode) => boolean; marks: ReadonlyMap<string, StepStatus>; onMark: (id: string, status: StepStatus | null) => void }; height?: string; refit?: number; topControls?: React.ReactNode; /** A panel shown on the map's top left, above the key dates (the student's progress). Given a function, it can move the map to a step. */ mapPanel?: React.ReactNode | ((map: MapControls) => React.ReactNode); portalContainer?: React.RefObject<HTMLElement | null>; onReady?: () => void }) {
  const [selected, setSelected] = useState<CompiledNode | null>(null)
  const measured = useMeasureVersion()
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `measured` redraws the map once the real font is measuring text
  const svg = useMemo(() => renderRoadmapSvg(graph, registry, personal), [graph, registry, personal, measured])
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph])
  const frame = useRef<HTMLDivElement>(null)
  const shell = useRef<HTMLDivElement>(null)
  // The step the pointer is on. Every reader sees what kind of step it is; a student who can mark it also gets its "Mark this step" row, drawn inside the map so it moves and scales with the steps.
  const [hover, setHover] = useState<{ id: string } | null>(null)
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef<{ moved: number; pinch?: number }>({ moved: 0 })
  // While the map glides to a step it animates.
  const [gliding, setGliding] = useState(false)
  // The step the reader last clicked or jumped to. It stays outlined and glowing, and the previous and next buttons move along the route from it.
  const [current, setCurrent] = useState<string | null>(null)
  const [datesOpen, setDatesOpen] = useState(true)
  const glide = useRef<ReturnType<typeof setTimeout>>(undefined)
  const dates = useMemo(
    () => graph.nodes.filter((n) => n.deadline).map((n) => ({ id: n.id, label: n.deadline!.label, title: n.title, date: n.deadline!.date })).sort((a, b) => a.date.localeCompare(b.date)),
    [graph],
  )
  const startId = graph.nodes.find((n) => n.startLine)?.id
  const endId = graph.nodes.find((n) => n.endLine)?.id
  const at = current ? graph.route.indexOf(current) : -1
  const prevId = at > 0 ? graph.route[at - 1] : undefined
  const nextId = at >= 0 ? graph.route[at + 1] : undefined

  /** Zooms by a factor around a point given in frame coordinates, so the point under the cursor stays put. */
  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    setView((v) => {
      const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.k * factor))
      const f = k / v.k
      return { k, x: px - (px - v.x) * f, y: py - (py - v.y) * f }
    })
  }, [])

  /**
   * Glides the map to a step and makes it the current one. The view is zoomed to hold the step together with the steps it connects to and its
   * neighbours on the route, as large as fits (never past 120%), with the whole group (including any start or end line sticking out of a step) centred. If those are spread too far apart to stay readable, it holds the route neighbours
   * only, and then just the step.
   */
  const focusNode = useCallback(
    (id: string) => {
      const n = byId.get(id)
      const el = frame.current
      if (!n || !el) return
      const { width, height } = el.getBoundingClientRect()
      const linked = new Set<string>()
      for (const e of graph.edges) {
        if (e.source === id) linked.add(e.target)
        else if (e.target === id) linked.add(e.source)
      }
      const at = graph.route.indexOf(id)
      const neighbours = new Set<string>([graph.route[at - 1], graph.route[at + 1]].filter((x): x is string => !!x && at >= 0))
      const PAD = 56
      // Roadmaps tend to hug the left side of the canvas, so the group sits a little left of the middle of the free space. The key dates panel
      // covers the left edge while it is showing (12px gap + 11rem wide + 12px gap), so that space starts to its right.
      const ANCHOR_X = 0.4
      const inset = dates.length > 0 ? 200 : 0
      const room = Math.max(width - inset, width / 2)
      const anchor = width - room + room * ANCHOR_X
      const ox = graph.originX ?? 0
      const oy = graph.originY ?? 0
      /** A step's box, grown to take in the start or end line that sticks out of it. */
      const extent = (b: CompiledNode) => {
        const r = { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h }
        for (const l of [b.startLine, b.endLine]) {
          if (!l) continue
          if (l.side === 'left') r.x0 -= l.length
          else if (l.side === 'right') r.x1 += l.length
          else if (l.side === 'top') r.y0 -= l.length
          else r.y1 += l.length
        }
        return r
      }
      // The group is centred as a whole. For a step in the middle of a run, the step lands in the middle; for the first or last step the group
      // sits to one side of it, so the step stays at the edge with what follows it filling the rest.
      const frameFor = (ids: Set<string>) => {
        const boxes = [n, ...[...ids].map((x) => byId.get(x)).filter((x): x is CompiledNode => !!x)].map(extent)
        const x0 = Math.min(...boxes.map((b) => b.x0))
        const y0 = Math.min(...boxes.map((b) => b.y0))
        const x1 = Math.max(...boxes.map((b) => b.x1))
        const y1 = Math.max(...boxes.map((b) => b.y1))
        const k = Math.min(1.2, (2 * room * ANCHOR_X - 2 * PAD) / (x1 - x0), (height - 2 * PAD) / (y1 - y0))
        // The drawing starts at (originX, originY) when something sticks out above or to the left, so positions are measured from there.
        return { k, x: anchor - ((x0 + x1) / 2 - ox) * k, y: height / 2 - ((y0 + y1) / 2 - oy) * k }
      }
      const READABLE = 0.4
      const all = new Set([...linked, ...neighbours])
      let next = frameFor(all)
      if (next.k < READABLE) next = frameFor(neighbours)
      if (next.k < READABLE) next = frameFor(new Set())
      clearTimeout(glide.current)
      setGliding(true)
      setView(next)
      setCurrent(id)
      glide.current = setTimeout(() => setGliding(false), 500)
    },
    [byId, graph, dates.length],
  )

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
  // The map's text is laid out from the real font's measurements, so the map is drawn once, when the font is in and the frame is measured.
  // Until then a placeholder the size of the fitted map stands in for it, and nothing is drawn twice.
  const [placed, setPlaced] = useState(false)
  useEffect(() => {
    if (!fitted.current) {
      fitted.current = true
      const show = () => {
        fit(true)
        setPlaced(true)
        onReady?.()
      }
      // After the font loads, the text measurer redraws in the same moment; waiting a tick lets it do that first, so the map first appears already measured.
      if (document.fonts?.ready) void document.fonts.ready.then(() => setTimeout(show, 0))
      else show()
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

  // Left and right arrow keys step back and forward along the route. Right with no step chosen yet goes to the start.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const back = matches(e, 'step.prev', isMacNow())
      if (!back && !matches(e, 'step.next', isMacNow())) return
      if (e.defaultPrevented || selected) return
      const t = e.target as HTMLElement | null
      // Leave the keys alone while the reader is typing or using a menu, list or dialog.
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="menu"], [role="listbox"], [role="dialog"], [role="slider"]')) return
      const id = back ? prevId : at < 0 ? startId : nextId
      if (!id) return
      e.preventDefault()
      focusNode(id)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [prevId, nextId, startId, at, selected, focusNode])

  // Space never scrolls the roadmap page: the map is moved by dragging, and Space on a focused step opens it (above). It still types a space in a field,
  // presses a focused button or link, and works inside an open menu or dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"], button, a[href], [role="button"], [role="tab"], [role="checkbox"], [role="switch"], [role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], [role="slider"]')) return
      e.preventDefault()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // The bar (the step's type, and the marks for a student) is part of the map, so it is drawn at the map's scale. Zoomed far out it would be too small to use, so it is left off there (the step's drawer still has the marks).
  const hoverNode = hover ? byId.get(hover.id) : undefined
  const hoverSpec = hoverNode ? registry.nodes[hoverNode.typeKey] : undefined
  // The groups the pointer is in: the hovered group itself, or every group around the hovered step (a group inside a group counts both). Each is
  // outlined, and the nearest one shows its type bar ("Task group") as well as the hovered step's, so the reader sees what holds the step too.
  const hoverGroups = useMemo(() => {
    const out: CompiledNode[] = []
    for (let n = hoverNode; n; n = n.parentId ? byId.get(n.parentId) : undefined) {
      const shape = registry.nodes[n.typeKey]?.shape
      if (shape === 'group' || shape === 'container') out.push(n)
    }
    return out
  }, [hoverNode, byId, registry])
  const groupGlow = useMemo(
    () => Object.fromEntries(hoverGroups.map((g) => [`& [data-node-id="${g.id.replace(/["\\]/g, '')}"] > rect:first-of-type`, { filter: 'drop-shadow(0 0 3px rgba(82, 82, 91, 0.28)) drop-shadow(0 0 8px rgba(82, 82, 91, 0.16))' }])),
    [hoverGroups],
  )
  const zoomedIn = view.k >= MIN_MENU_ZOOM
  const keepMenu = () => clearTimeout(hoverTimer.current)
  const closeMenuSoon = () => {
    clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => setHover(null), 180)
  }
  const onPointerOver = (e: React.PointerEvent) => {
    if (pointers.current.size > 0 || e.pointerType === 'touch') return
    const el = (e.target as Element).closest('[data-node-id]')
    const node = el ? byId.get(el.getAttribute('data-node-id') ?? '') : undefined
    if (!el || !node || !registry.nodes[node.typeKey]) return
    keepMenu()
    setHover({ id: node.id })
  }
  const onPointerDown = (e: React.PointerEvent) => {
    setHover(null)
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
    setHover(null)
    const el = (target as Element | null)?.closest('[data-node-id]')
    const node = el ? byId.get(el.getAttribute('data-node-id') ?? '') : undefined
    // Clicking empty canvas clears the current step.
    if (!node) setCurrent(null)
    if (node && registry.nodes[node.typeKey]?.shape !== 'group') {
      setSelected(node)
      setCurrent(node.id)
    }
  }

  return (
    <>
      <Box position="relative" ref={shell}>
        <Box
          ref={frame}
          overflow="hidden"
          h={height}
          cursor="grab"
          userSelect="none"
          bg="#fafafa"
          style={{ ...gridStyle(view), transition: gliding ? 'background-position 0.45s ease' : undefined }}
          css={{ touchAction: 'pan-y' }}
          onPointerDown={onPointerDown}
          onPointerOver={onPointerOver}
          onPointerOut={(e) => (e.target as Element).closest('[data-node-id]') && closeMenuSoon()}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClick={(e) => {
            // A drag that ends over a step is not a click on it.
            if (gesture.current.moved <= 4) pick(e.target)
          }}
          onKeyDown={(e) => {
            if (!matches(e, 'step.open', isMacNow())) return
            // Space (or Enter) opens the step; it must not also scroll the page.
            e.preventDefault()
            pick(e.target)
          }}
        >
          {placed ? (
            <Box
              style={{ position: 'relative', width: graph.width, height: graph.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, transformOrigin: '0 0', transition: gliding ? 'transform 0.45s ease' : undefined }}
              css={{ '& svg': { display: 'block', overflow: 'visible' }, '& svg text': { textRendering: 'geometricPrecision', fontFamily: 'var(--font-plex), \'IBM Plex Sans\', system-ui, sans-serif' }, '& .rm-node': { cursor: 'pointer', outline: 'none' }, '& .rm-node:focus-visible rect': { stroke: '#2563EB', strokeWidth: 3 }, '& .rm-node rect, & .rm-node': { transition: 'filter 0.15s ease-out, stroke 0.2s, opacity 0.15s' },
                // Hovering a step lifts it off the map with a soft neutral shadow (its own colours stay as they are), so the reader sees what a click opens.
                // A faded step (not for this reader) comes up a little while the pointer is on it. Groups never lift (they open nothing): a faint grey halo
                // shows just outside their border (on the box alone, not its title), while the pointer is on them or on any step inside them (see groupGlow).
                // The current step keeps its own glow while hovered.
                [`& .rm-node:not(.rm-holder)${current ? `:not([data-node-id="${current.replace(/["\\]/g, '')}"])` : ''}:hover`]: { filter: 'drop-shadow(0 1px 2px rgba(15, 23, 42, 0.22)) drop-shadow(0 6px 14px rgba(15, 23, 42, 0.14))' },
                '& .rm-node.rm-dim:not(.rm-holder):hover': { opacity: 0.75 },
                '& .rm-holder': { cursor: 'inherit' },
                '& .rm-holder > rect:first-of-type': { transition: 'filter 0.15s ease-out' },
                ...groupGlow, ...(current ? { [`& [data-node-id="${current.replace(/["\\]/g, '')}"]`]: { filter: 'drop-shadow(0 0 5px rgba(217,70,239,0.75)) drop-shadow(0 0 14px rgba(217,70,239,0.4))' }, [`& [data-node-id="${current.replace(/["\\]/g, '')}"] rect`]: { stroke: '#C026D3', strokeWidth: 4 } } : {}) }}
            >
              <div dangerouslySetInnerHTML={{ __html: svg }} />
              {zoomedIn &&
                // Only one group names itself: the hovered group, by its own bar (so none is added here), or else the group that holds the hovered step.
                // The groups around it just darken their borders.
                hoverGroups
                  .filter((g) => hoverGroups[0]?.id !== hoverNode?.id && registry.nodes[g.typeKey])
                  .slice(0, 1)
                  .map((g) => (
                    <StepStatusRow
                      key={g.id}
                      spec={registry.nodes[g.typeKey]!}
                      canMark={false}
                      center={g.x - (graph.originX ?? 0) + g.w / 2}
                      top={g.y - (graph.originY ?? 0) - STATUS_ROW_HEIGHT - STATUS_ROW_GAP}
                      onEnter={keepMenu}
                      onLeave={closeMenuSoon}
                      onChoose={() => {}}
                    />
                  ))}
              {hoverNode && hoverSpec && zoomedIn && (
                <StepStatusRow
                  spec={hoverSpec}
                  canMark={!!statusMenu?.enabled(hoverNode)}
                  center={hoverNode.x - (graph.originX ?? 0) + hoverNode.w / 2}
                  top={hoverNode.y - (graph.originY ?? 0) - STATUS_ROW_HEIGHT - STATUS_ROW_GAP}
                  status={statusMenu?.marks.get(hoverNode.id)}
                  onEnter={keepMenu}
                  onLeave={closeMenuSoon}
                  onChoose={(status) => {
                    statusMenu?.onMark(hoverNode.id, status)
                    setHover(null)
                  }}
                />
              )}
            </Box>
          ) : null}
          {!placed && (
            // Same place and size as the fitted map: never larger than actual size, centred in the frame.
            <Flex w="full" h="full" align="center" justify="center" role="status" aria-label="Loading the map">
              <RoadmapSkeleton width={graph.width} height={graph.height} />
            </Flex>
          )}
        </Box>
        <Flex position="absolute" visibility={placed ? 'visible' : 'hidden'} bottom="3" right="3" maxW="calc(100% - 1.5rem)" align="flex-end" gap="2">
          <Flex {...PILL} align="center" role="toolbar" aria-label="Move along the route">
            <ToolButton label="Go to the start" onClick={() => startId && focusNode(startId)} disabled={!startId}><FirstStepIcon /></ToolButton>
            <ToolButton label="Previous step (←)" onClick={() => prevId && focusNode(prevId)} disabled={!prevId}><PrevStepIcon /></ToolButton>
            <ToolButton label="Next step (→)" onClick={() => nextId && focusNode(nextId)} disabled={!nextId}><NextStepIcon /></ToolButton>
            <ToolButton label="Go to the end" onClick={() => endId && focusNode(endId)} disabled={!endId}><LastStepIcon /></ToolButton>
          </Flex>
          <Flex {...PILL} direction="column" align="center" role="toolbar" aria-label="Map zoom" aria-orientation="vertical">
            <ToolButton label="Zoom in" onClick={() => { const r = frame.current!.getBoundingClientRect(); zoomAt(1.25, r.width / 2, r.height / 2) }}><PlusIcon /></ToolButton>
            <ToolButton label="Zoom out" onClick={() => { const r = frame.current!.getBoundingClientRect(); zoomAt(1 / 1.25, r.width / 2, r.height / 2) }}><MinusIcon /></ToolButton>
            <Separator w="4" my="0.5" />
            <ToolButton label="Fit the whole map" onClick={() => fit(true)}><FitIcon /></ToolButton>
          </Flex>
        </Flex>
        {topControls && (
          <Flex {...PILL} position="absolute" visibility={placed ? 'visible' : 'hidden'} top="3" right="3" align="center" role="toolbar" aria-label="Map options">
            {topControls}
          </Flex>
        )}
        {!placed && (
          // The controls take their places as pills, so the frame already has the shape it will have.
          <>
            <Skeleton position="absolute" bottom="3" right="3" h="9" w="40" borderRadius="lg" />
            <Skeleton position="absolute" top="3" right="3" h="9" w="28" borderRadius="lg" />
            {dates.length > 0 && <Skeleton position="absolute" top="3" left="3" h="40" w="44" borderRadius="lg" />}
          </>
        )}
        {(dates.length > 0 || mapPanel) && (
          // The left column: the student's progress, then the key dates. It never grows past the map, and the dates scroll when they run out of room.
          <Flex position="absolute" visibility={placed ? 'visible' : 'hidden'} top="3" left="3" w="44" maxH="calc(100% - 1.5rem)" direction="column" gap="2" pointerEvents="none" css={{ '& > *': { pointerEvents: 'auto' } }}>
          {typeof mapPanel === 'function' ? mapPanel({ focus: focusNode, current }) : mapPanel}
          {dates.length > 0 && (
          <Box
            flexShrink={1}
            minH="0"
            overflowY="auto"
            bg="bg.panel/75"
            backdropFilter="blur(8px)"
            borderWidth="1px"
            borderColor="border.muted"
            borderRadius="lg"
            boxShadow="md"
            role="region"
            aria-label="Key dates"
          >
            <Flex as="button" w="full" align="center" gap="2" px="2.5" py="1.5" fontSize="xs" fontWeight="semibold" onClick={() => setDatesOpen((o) => !o)} aria-expanded={datesOpen} title={datesOpen ? 'Hide key dates' : 'Show key dates'} cursor="pointer">
              <CalendarIcon />
              <Text flex="1" textAlign="start">Key dates</Text>
              <Box transform={datesOpen ? undefined : 'rotate(-90deg)'} transition="transform 0.15s"><ChevronDownIcon /></Box>
            </Flex>
            {datesOpen && (
              <Stack gap="0" pb="1">
                {dates.map((d) => (
                  <Box
                    as="button"
                    key={d.id}
                    textAlign="start"
                    px="2.5"
                    py="1.5"
                    cursor="pointer"
                    bg={current === d.id ? 'fuchsia.subtle' : undefined}
                    _hover={{ bg: current === d.id ? 'fuchsia.subtle' : 'bg.muted' }}
                    onClick={() => focusNode(d.id)}
                  >
                    <Text fontSize="xs" fontWeight="semibold">{d.label}</Text>
                    <Text fontSize="xs" color="fg.muted" lineClamp="2">{d.title}</Text>
                  </Box>
                ))}
              </Stack>
            )}
          </Box>
          )}
          </Flex>
        )}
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
                        {selected.audience ?? 'Everyone'}
                      </Badge>
                      {selected.deadline && <Badge bg="black" color="white">Deadline {selected.deadline.label}</Badge>}
                    </Box>
                    {selected.note && <Text fontWeight="medium">{selected.note}</Text>}
                    {stepExtra?.(selected)}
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

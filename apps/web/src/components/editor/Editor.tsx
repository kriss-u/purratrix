'use client'

import {
  addEdge,
  Background,
  ConnectionMode,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useViewport,
  type Connection,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './editor.css'
import { Badge, Box, Button, Dialog, Flex, Portal, Separator, Stack, Switch, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { compileRoadmap, ensureMarkers, markerSize, minNodeHeight, parseRoadmapDoc, RoadmapDoc, type CompileIssue, type Registry, type RoadmapDocT } from '@ecm/graph-core'
import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { graphql } from '@/gql'
import { Swatch } from '../Legend'
import { Logo } from '../Logo'
import { CONTAINER_TYPES, OVERLAY_TYPES, defaultSize, docToFlow, edgeStyle, flowToDoc, makeFlowEdge, type FlowEdge, type FlowNode, type StepData } from './convert'
import { BackIcon, RedoIcon, RevertIcon, UndoIcon } from './icons'
import { Inspector } from './Inspector'
import { PaletteSwatch } from './PaletteSwatch'
import { StageNode, StepNode } from './nodes'
import { RegistryProvider } from './RegistryContext'

const SaveDraftMutation = graphql(`
  mutation SaveDraft($roadmapId: ID!, $doc: JSON!, $baseRev: Int!) {
    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {
      rev
      issues
    }
  }
`)

const PublishMutation = graphql(`
  mutation PublishRoadmap($roadmapId: ID!, $confirmHeldBack: Boolean) {
    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {
      ok
      needsConfirm
      issues
      heldBack
    }
  }
`)

const nodeTypes = { step: StepNode, stage: StageNode }

const DRAG_TYPE = 'application/x-ecm-palette'
const STAGE_KEY = '__stage__'

export type EditorProps = {
  roadmapId: string
  rev: number
  doc: unknown
  title: string
  program: string
  degree: string
  slug: string
  isPublished: boolean
  registry: Registry
}

type Snapshot = { nodes: FlowNode[]; edges: FlowEdge[] }

const HISTORY_LIMIT = 100
const HISTORY_MERGE_MS = 500

type SaveStatus = 'saved' | 'dirty' | 'saving' | 'invalid' | 'conflict' | 'error'

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: 'All changes saved',
  dirty: 'Unsaved changes',
  saving: 'Saving',
  invalid: 'Fix the highlighted fields to save',
  conflict: 'Someone else changed this draft. Reload the page.',
  error: 'Could not save. Retrying on the next change.',
}

/**
 * Generates a short unique id for new nodes, stages and edges.
 */
function newId(prefix: string): string {
  return `${prefix}${Math.random().toString(36).slice(2, 9)}`
}

/**
 * A text button for the floating toolbar, with an optional leading icon.
 */
function ToolButton({ label, onClick, disabled, title, icon }: { label: string; onClick: () => void; disabled?: boolean; title?: string; icon?: React.ReactNode }) {
  return (
    <Button size="sm" variant="ghost" onClick={onClick} disabled={disabled} title={title ?? label}>
      {icon}
      {label}
    </Button>
  )
}

/**
 * A palette card. Drag it onto the canvas, or click it to add at the centre of the view.
 */
function PaletteItem({ dragKey, label, armed, onClick, onDragStart, children }: { dragKey: string; label: string; armed: boolean; onClick: () => void; onDragStart: () => void; children: React.ReactNode }) {
  return (
    <Flex
      as="button"
      draggable
      onDragStart={(e: DragEvent) => {
        e.dataTransfer.setData(DRAG_TYPE, dragKey)
        e.dataTransfer.effectAllowed = 'copy'
        onDragStart()
      }}
      onClick={onClick}
      aria-pressed={armed}
      aria-label={`Place ${label}`}
      title={label}
      align="center"
      w="full"
      h="34px"
      px="2"
      borderRadius="md"
      cursor="grab"
      bg={armed ? 'bg.muted' : undefined}
      boxShadow={armed ? 'inset 0 0 0 1.5px var(--chakra-colors-border-inverted)' : undefined}
      _hover={{ bg: 'bg.muted' }}
      _active={{ cursor: 'grabbing' }}
    >
      <Box pointerEvents="none">{children}</Box>
    </Flex>
  )
}

/**
 * The editor canvas with palette, inspector, autosave and publish. Must sit inside a ReactFlowProvider.
 */
function EditorInner(props: EditorProps) {
  const { registry, roadmapId } = props
  const rf = useReactFlow<FlowNode, FlowEdge>()
  const router = useRouter()
  const canvasRef = useRef<HTMLDivElement>(null)
  // The palette item picked by clicking it. While set, a preview follows the cursor and the next canvas click places it.
  const [armed, setArmed] = useState<string | null>(null)
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null)
  const { zoom } = useViewport()
  // Roadmaps saved before Start and End existed get an unlabeled pair here, so authors can see, move and label them.
  const startDoc = useMemo(() => ensureMarkers(parseRoadmapDoc(props.doc)), [props.doc])
  const base = useRef<RoadmapDocT>(startDoc)
  const initial = useMemo(() => docToFlow(startDoc, registry), [startDoc, registry])
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initial.edges)
  const [snap, setSnap] = useState(true)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [serverIssues, setServerIssues] = useState<CompileIssue[] | null>(null)
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [confirm, setConfirm] = useState<string[] | null>(null)
  const [published, setPublished] = useState(props.isPublished)

  const [saveDraft] = useMutation(SaveDraftMutation)
  const [publishRoadmap, publishState] = useMutation(PublishMutation)

  const revRef = useRef(props.rev)
  const lastSaved = useRef(JSON.stringify(flowToDoc(initial.nodes, initial.edges, startDoc)))
  const queue = useRef<Promise<void>>(Promise.resolve())

  const doc = useMemo(() => flowToDoc(nodes, edges, base.current), [nodes, edges])
  const docJson = useMemo(() => JSON.stringify(doc), [doc])
  const latestJson = useRef(docJson)
  latestJson.current = docJson
  const valid = useMemo(() => RoadmapDoc.safeParse(doc).success, [doc])

  const local = useMemo(() => {
    if (!valid) return { issues: [{ kind: 'invalid', message: 'Some fields are empty or invalid' }] as CompileIssue[], held: new Set<string>() }
    const result = compileRoadmap(doc, new Set(Object.keys(registry.nodes)))
    return { issues: result.issues, held: new Set(result.graph.heldBack) }
  }, [doc, valid, registry])

  const displayNodes = useMemo(
    () => nodes.map((n) => (n.data.kind === 'step' && local.held.has(n.id) ? { ...n, data: { ...n.data, flag: true } } : n)),
    [nodes, local],
  )

  /**
   * Saves the latest document if it differs from the last saved one. Calls are chained so saves never overlap.
   */
  const save = useCallback((): Promise<void> => {
    queue.current = queue.current.then(async () => {
      const json = latestJson.current
      if (json === lastSaved.current) return
      if (!RoadmapDoc.safeParse(JSON.parse(json)).success) {
        setStatus('invalid')
        return
      }
      setStatus('saving')
      try {
        const result = await saveDraft({ variables: { roadmapId, doc: JSON.parse(json), baseRev: revRef.current } })
        const data = result.data?.saveDraft
        if (data) {
          revRef.current = data.rev
          lastSaved.current = json
          base.current = JSON.parse(json) as RoadmapDocT
          setServerIssues(data.issues as CompileIssue[])
          setStatus(latestJson.current === json ? 'saved' : 'dirty')
        }
      } catch (error) {
        setStatus(String(error).includes('changed since') ? 'conflict' : 'error')
      }
    })
    return queue.current
  }, [roadmapId, saveDraft])

  useEffect(() => {
    if (docJson === lastSaved.current) {
      setStatus((s) => (s === 'dirty' || s === 'invalid' ? 'saved' : s))
      return
    }
    setStatus((s) => (s === 'conflict' || s === 'saving' ? s : valid ? 'dirty' : 'invalid'))
    if (!valid) return
    const timer = setTimeout(() => void save(), 1200)
    return () => clearTimeout(timer)
  }, [docJson, valid, save])

  /**
   * Discards everything changed since the last successful save and reloads the canvas from that saved version.
   */
  const revertToSaved = useCallback(() => {
    if (!window.confirm('Discard changes since the last save? This cannot be undone.')) return
    const saved = docToFlow(base.current, registry)
    setNodes(saved.nodes)
    setEdges(saved.edges)
    setBanner(null)
    setConfirm(null)
    setStatus('saved')
  }, [registry, setNodes, setEdges])

  const canRevert = docJson !== lastSaved.current && status !== 'saving' && status !== 'conflict'

  const hist = useRef<{ past: Snapshot[]; future: Snapshot[]; cur: Snapshot; json: string; last: number; restoring: boolean }>({
    past: [],
    future: [],
    cur: { nodes: initial.nodes, edges: initial.edges },
    json: docJson,
    last: 0,
    restoring: false,
  })
  const [histSize, setHistSize] = useState({ undo: 0, redo: 0 })
  const syncHist = () => setHistSize({ undo: hist.current.past.length, redo: hist.current.future.length })

  /**
   * Records history. Changes to the document push the previous state; rapid changes (drags, typing) merge into one step.
   */
  useEffect(() => {
    const h = hist.current
    if (docJson === h.json) {
      h.cur = { nodes, edges }
      return
    }
    if (h.restoring) {
      h.restoring = false
    } else {
      const now = Date.now()
      if (now - h.last > HISTORY_MERGE_MS) {
        h.past.push(h.cur)
        if (h.past.length > HISTORY_LIMIT) h.past.shift()
      }
      h.future = []
      h.last = now
    }
    h.json = docJson
    h.cur = { nodes, edges }
    syncHist()
  }, [docJson, nodes, edges])

  /**
   * Moves one step through history. Steps that would not change the document are skipped.
   */
  const travel = useCallback(
    (from: 'past' | 'future', to: 'past' | 'future') => {
      const h = hist.current
      let target: Snapshot | undefined
      while ((target = h[from].pop())) {
        h[to].push(h.cur)
        if (JSON.stringify(flowToDoc(target.nodes, target.edges, base.current)) !== h.json) break
        h.cur = target
        target = undefined
      }
      if (!target) return syncHist()
      h.restoring = true
      h.last = 0
      setNodes(target.nodes)
      setEdges(target.edges)
    },
    [setNodes, setEdges],
  )
  const undo = useCallback(() => travel('past', 'future'), [travel])
  const redo = useCallback(() => travel('future', 'past'), [travel])

  /**
   * Cmd+Z / Cmd+Shift+Z on Mac, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y elsewhere. Left alone inside text fields so they keep their own undo.
   */
  useEffect(() => {
    const mac = /Mac|iPhone|iPad/.test(navigator.platform)
    const onKey = (e: KeyboardEvent) => {
      if (!(mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return
      const key = e.key.toLowerCase()
      if (key === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (key === 'y' && !mac && !e.shiftKey) {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  const selectedNode = nodes.find((n) => n.selected)
  const selectedEdge = edges.find((e) => e.selected)

  /**
   * Applies a partial update to a step's data and keeps the React Flow size and layer in step with it.
   */
  const patchStep = useCallback(
    (id: string, patch: Partial<StepData>) =>
      setNodes((ns) =>
        ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'step') return n
          const merged = { ...n.data, ...patch }
          // Never leave a shape smaller than its text needs.
          const data = { ...merged, h: Math.max(merged.h, minNodeHeight(merged.content.title, merged.w, registry.nodes[merged.typeKey])) }
          return { ...n, data, width: data.w, height: data.h, zIndex: CONTAINER_TYPES.includes(data.typeKey) ? 0 : 1 }
        }),
      ),
    [setNodes, registry],
  )

  const patchContent = useCallback(
    (id: string, patch: Partial<StepData['content']>) =>
      setNodes((ns) =>
        ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'step') return n
          const content = { ...n.data.content, ...patch }
          if (n.data.typeKey === 'start' || n.data.typeKey === 'end') {
            // Naming a Start or End turns the small anchor into a pill, and clearing the name turns it back. The center stays put.
            const [w, h] = markerSize(n.data.typeKey, !!content.title.trim())
            if (w === n.data.w && h === n.data.h) return { ...n, data: { ...n.data, content } }
            const position = { x: n.position.x + (n.data.w - w) / 2, y: n.position.y + (n.data.h - h) / 2 }
            return { ...n, position, width: w, height: h, data: { ...n.data, w, h, content } }
          }
          // A longer title wraps onto more lines, so the shape grows to keep the text inside it.
          const h = Math.max(n.data.h, minNodeHeight(content.title, n.data.w, registry.nodes[n.data.typeKey]))
          return { ...n, height: h, data: { ...n.data, h, content } }
        }),
      ),
    [setNodes, registry],
  )

  const patchStage = useCallback(
    (id: string, label: string) =>
      setNodes((ns) => ns.map((n) => (n.id === id && n.data.kind === 'stage' ? { ...n, data: { ...n.data, label } } : n))),
    [setNodes],
  )

  const setParent = useCallback(
    (id: string, parentId: string | null) =>
      setNodes((ns) => {
        const child = ns.find((n) => n.id === id)
        if (!child) return ns
        const oldParent = child.parentId ? ns.find((n) => n.id === child.parentId) : undefined
        const parent = parentId ? ns.find((n) => n.id === parentId) : undefined
        const absX = child.position.x + (oldParent?.position.x ?? 0)
        const absY = child.position.y + (oldParent?.position.y ?? 0)
        const moved: FlowNode = {
          ...child,
          parentId: parent?.id,
          position: { x: absX - (parent?.position.x ?? 0), y: absY - (parent?.position.y ?? 0) },
        }
        return [...ns.filter((n) => n.id !== id), moved]
      }),
    [setNodes],
  )

  const setConnector = useCallback(
    (id: string, key: string) =>
      setEdges((es) => es.map((e) => (e.id === id ? { ...e, data: { connectorKey: key }, style: edgeStyle(registry.connectors[key]) } : e))),
    [setEdges, registry],
  )

  /**
   * Adds a node of the given registry type at the middle of the visible canvas and selects it.
   */
  const addStep = useCallback(
    (typeKey: string, at?: { x: number; y: number }) => {
      const spec = registry.nodes[typeKey]
      const [w, h] = defaultSize(typeKey)
      const center = at ? { x: at.x - w / 2, y: at.y - h / 2 } : rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
      const container = CONTAINER_TYPES.includes(typeKey)
      const node: FlowNode = {
        id: newId('n'),
        type: 'step',
        position: { x: Math.round(center.x / 10) * 10, y: Math.round(center.y / 10) * 10 },
        width: w,
        height: h,
        zIndex: container ? 0 : 1,
        selected: true,
        data: {
          kind: 'step',
          typeKey,
          anytime: false,
          w,
          h,
          content: {
            title: typeKey === 'group_box' ? 'Group' : (spec?.name ?? 'New step'),
            why: '',
            links: [],
            requirement: 'required',
            rule: null,
          },
        },
      }
      setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), node])
      setEdges((es) => es.map((e) => ({ ...e, selected: false })))
    },
    [rf, registry, setNodes, setEdges],
  )

  const addStage = useCallback((at?: { x: number; y: number }) => {
    const center = at ?? rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
    const node: FlowNode = {
      id: `stage:${newId('st')}`,
      type: 'stage',
      position: { x: Math.round(center.x / 10) * 10, y: Math.round(center.y / 10) * 10 },
      data: { kind: 'stage', label: 'New stage', h: 64 },
      zIndex: 2,
      selected: true,
    }
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), node])
  }, [rf, setNodes])

  /**
   * Places the armed palette item where the canvas was clicked, then puts the item down.
   */
  const placeArmed = useCallback(
    (clientX: number, clientY: number) => {
      if (!armed) return
      const at = rf.screenToFlowPosition({ x: clientX, y: clientY })
      if (armed === STAGE_KEY) addStage(at)
      else addStep(armed, at)
      setArmed(null)
      setGhost(null)
    },
    [armed, rf, addStep, addStage],
  )

  useEffect(() => {
    if (!armed) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setArmed(null)
        setGhost(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [armed])

  const onDragOver = useCallback((e: DragEvent) => {
    if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }, [])

  /**
   * Drops a palette item onto the canvas, centred on the cursor.
   */
  const onDrop = useCallback(
    (e: DragEvent) => {
      const key = e.dataTransfer.getData(DRAG_TYPE)
      if (!key) return
      e.preventDefault()
      const at = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
      if (key === STAGE_KEY) addStage(at)
      else addStep(key, at)
    },
    [rf, addStep, addStage],
  )

  /** Whether a node is a Start or End, whose connector is the dashed lead-in instead of the route. */
  const isMarker = useCallback((id: string | null) => {
    const key = (rf.getNode(id ?? '')?.data as StepData | undefined)?.typeKey
    return key === 'start' || key === 'end'
  }, [rf])

  const onConnect = useCallback(
    (c: Connection) =>
      setEdges((es) =>
        es.some((e) => e.source === c.source && e.target === c.target)
          ? es
          : addEdge(makeFlowEdge({ id: newId('e'), source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? undefined, targetHandle: c.targetHandle ?? undefined, connectorKey: isMarker(c.source) || isMarker(c.target) ? 'lead' : 'route' }, registry), es),
      ),
    [setEdges, registry, isMarker],
  )

  /**
   * After a delete: detach children of deleted containers, and join the route around a deleted route step.
   */
  const onNodesDelete = useCallback(
    (deleted: FlowNode[]) => {
      const gone = new Set(deleted.map((n) => n.id))
      setNodes((ns) =>
        ns.map((n) => {
          const parent = n.parentId ? deleted.find((d) => d.id === n.parentId) : undefined
          return parent ? { ...n, parentId: undefined, position: { x: n.position.x + parent.position.x, y: n.position.y + parent.position.y } } : n
        }),
      )
      const joins: FlowEdge[] = []
      for (const node of deleted) {
        const incoming = edges.filter((e) => e.target === node.id && e.data?.connectorKey === 'route' && !gone.has(e.source))
        const outgoing = edges.filter((e) => e.source === node.id && e.data?.connectorKey === 'route' && !gone.has(e.target))
        if (incoming.length === 1 && outgoing.length === 1) {
          joins.push(makeFlowEdge({ id: newId('e'), source: incoming[0]!.source, target: outgoing[0]!.target, connectorKey: 'route' }, registry))
        }
      }
      if (joins.length) setEdges((es) => [...es, ...joins])
    },
    [edges, registry, setNodes, setEdges],
  )

  const deleteSelected = useCallback(() => {
    if (selectedEdge) void rf.deleteElements({ edges: [{ id: selectedEdge.id }] })
    else if (selectedNode) void rf.deleteElements({ nodes: [{ id: selectedNode.id }] })
  }, [rf, selectedNode, selectedEdge])

  /**
   * Saves pending changes, then publishes. Held back nodes ask for a confirmation first.
   */
  const publish = useCallback(
    async (confirmHeldBack: boolean) => {
      setBanner(null)
      await save()
      const result = await publishRoadmap({ variables: { roadmapId, confirmHeldBack } }).catch(() => null)
      const data = result?.data?.publishRoadmap
      if (!data) return setBanner({ tone: 'error', text: 'Could not publish. Check your connection and try again.' })
      if (data.ok) {
        setConfirm(null)
        setPublished(true)
        return setBanner({ tone: 'ok', text: 'Published. Everyone can now see this version.' })
      }
      if (data.needsConfirm) return setConfirm(data.heldBack)
      setBanner({ tone: 'error', text: `Not published. ${(data.issues as CompileIssue[]).map((i) => i.message).join('. ')}` })
    },
    [save, publishRoadmap, roadmapId],
  )

  /**
   * Saves pending changes so the preview shows the latest draft, then opens the draft preview.
   */
  const openPreview = useCallback(async () => {
    await save()
    router.push(`/admin/roadmaps/${roadmapId}/preview`)
  }, [save, router, roadmapId])

  const issues = serverIssues && status === 'saved' ? serverIssues : local.issues
  const specs = Object.values(registry.nodes).filter((s) => !OVERLAY_TYPES.includes(s.key))

  return (
    <RegistryProvider value={registry}>
      <Flex direction="column" h="100vh" bg="bg">
        <Flex h="56px" px="4" gap="3" align="center" borderBottomWidth="1px" borderColor="border.muted" flexShrink={0}>
          <Logo href="/admin" compact />
          <Button asChild size="sm" variant="ghost">
            <NextLink href="/admin">
              <BackIcon />
              Roadmaps
            </NextLink>
          </Button>
          <Box flex="1" />
          <Text fontSize="sm" color={status === 'conflict' || status === 'error' || status === 'invalid' ? 'fg.error' : 'fg.muted'} aria-live="polite">
            {STATUS_TEXT[status]}
          </Text>
          <Button size="sm" variant="outline" onClick={() => void openPreview()} disabled={status === 'conflict'}>
            Preview
          </Button>
          <Button size="sm" loading={publishState.loading} onClick={() => void publish(false)} disabled={status === 'conflict'}>
            Publish
          </Button>
        </Flex>
        {banner && (
          <Flex role="status" px="4" py="2" gap="2" fontSize="sm" borderBottomWidth="1px" borderColor={banner.tone === 'ok' ? 'border.muted' : 'border.error'} bg={banner.tone === 'ok' ? 'bg.muted' : 'bg.error'} color={banner.tone === 'ok' ? 'fg' : 'fg.error'}>
            <Box as="span" aria-hidden fontWeight="bold">{banner.tone === 'ok' ? '✓' : '!'}</Box>
            {banner.text}
          </Flex>
        )}
        <Flex flex="1" minH="0">
          <Flex direction="column" w="260px" borderRightWidth="1px" borderColor="border.muted" flexShrink={0}>
            <Box px="5" pt="5" pb="4" borderBottomWidth="1px" borderColor="border.muted">
              <Text fontSize="lg" fontWeight="semibold" lineHeight="1.3">{props.program}, {props.degree}</Text>
              <Badge mt="2" variant="outline" colorPalette="gray">{published ? 'Editing draft' : 'Draft'}</Badge>
            </Box>
            <Stack gap="1" p="3" overflowY="auto" flex="1">
              <Text fontSize="xs" fontWeight="semibold" color="fg.muted" mb="1">ADD TO MAP</Text>
              <PaletteItem dragKey={STAGE_KEY} label="Stage divider" armed={armed === STAGE_KEY} onClick={() => setArmed((a) => (a === STAGE_KEY ? null : STAGE_KEY))} onDragStart={() => setArmed(null)}>
                <Flex align="center" gap="3">
                  <Flex w="48px" justify="center" flexShrink={0}><Box w="3px" h="20px" bg="black" /></Flex>
                  <Text fontSize="13px">Stage divider</Text>
                </Flex>
              </PaletteItem>
              {specs.map((s) => (
                <PaletteItem key={s.key} dragKey={s.key} label={s.name} armed={armed === s.key} onClick={() => setArmed((a) => (a === s.key ? null : s.key))} onDragStart={() => setArmed(null)}>
                  <Flex align="center" gap="3">
                    <PaletteSwatch spec={s} />
                    <Text fontSize="13px" truncate>{s.name}</Text>
                  </Flex>
                </PaletteItem>
              ))}
              <Text fontSize="sm" color="fg.muted">Drag an item onto the canvas, or click it and then click where it should go. Esc cancels.</Text>
            </Stack>
          </Flex>
          <Box
            ref={canvasRef}
            flex="1"
            minW="0"
            position="relative"
            bg="bg"
            onDragOver={onDragOver}
            onDrop={onDrop}
            onClickCapture={(e) => {
              if (!armed) return
              // Clicks on the floating toolbar still work; everything else on the canvas places the item.
              if ((e.target as HTMLElement).closest('[role="toolbar"]')) return
              e.stopPropagation()
              placeArmed(e.clientX, e.clientY)
            }}
            onMouseMove={(e) => {
              if (!armed) return
              const r = canvasRef.current?.getBoundingClientRect()
              if (r) setGhost({ x: e.clientX - r.left, y: e.clientY - r.top })
            }}
            onMouseLeave={() => setGhost(null)}
            css={armed ? { '& .react-flow__pane, & .react-flow__node, & .react-flow__edge': { cursor: 'crosshair !important' } } : undefined}
          >
            <ReactFlow
              nodes={displayNodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodesDelete={onNodesDelete}
              connectionMode={ConnectionMode.Loose}
              snapToGrid={snap}
              snapGrid={[10, 10]}
              elevateNodesOnSelect={false}
              deleteKeyCode={['Backspace', 'Delete']}
              minZoom={0.2}
              fitView
            >
              <Background gap={10} color="#e4e4e7" />
            </ReactFlow>
            {armed && ghost && (
              <Box
                position="absolute"
                left={`${ghost.x}px`}
                top={`${ghost.y}px`}
                transform={armed === STAGE_KEY ? `translate(-50%, 0) scale(${zoom})` : `translate(-50%, -50%) scale(${zoom})`}
                transformOrigin={armed === STAGE_KEY ? 'top center' : 'center'}
                opacity={0.75}
                pointerEvents="none"
                zIndex={6}
              >
                {armed === STAGE_KEY ? (
                  <Flex direction="column" align="center" gap="1">
                    <Box w="4px" h="48px" bg="black" />
                    <Text fontSize="sm" fontWeight="semibold">New stage</Text>
                  </Flex>
                ) : registry.nodes[armed] ? (
                  <Swatch spec={registry.nodes[armed]} label={registry.nodes[armed].name} size={{ w: defaultSize(armed)[0], h: defaultSize(armed)[1] }} />
                ) : null}
              </Box>
            )}
            <Flex
              position="absolute"
              bottom="4"
              left="50%"
              transform="translateX(-50%)"
              zIndex={5}
              align="center"
              gap="1"
              p="1"
              bg="bg.panel"
              borderWidth="1px"
              borderColor="border.muted"
              borderRadius="10px"
              boxShadow="md"
              role="toolbar"
              aria-label="Canvas tools"
            >
              <ToolButton label="Undo" title="Undo (Ctrl/Cmd+Z)" icon={<UndoIcon />} onClick={undo} disabled={histSize.undo === 0} />
              <ToolButton label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)" icon={<RedoIcon />} onClick={redo} disabled={histSize.redo === 0} />
              <ToolButton label="Revert" title="Discard changes since the last save" icon={<RevertIcon />} onClick={revertToSaved} disabled={!canRevert} />
              <Separator orientation="vertical" h="5" mx="1" />
              <Switch.Root size="sm" checked={snap} onCheckedChange={(e) => setSnap(!!e.checked)} px="2">
                <Switch.HiddenInput />
                <Switch.Control />
                <Switch.Label>Snap to grid</Switch.Label>
              </Switch.Root>
              <Separator orientation="vertical" h="5" mx="1" />
              <Button size="sm" variant="ghost" aria-label="Zoom out" onClick={() => void rf.zoomOut({ duration: 150 })}>-</Button>
              <Text fontSize="sm" fontWeight="medium" minW="12" textAlign="center">{Math.round(zoom * 100)}%</Text>
              <Button size="sm" variant="ghost" aria-label="Zoom in" onClick={() => void rf.zoomIn({ duration: 150 })}>+</Button>
              <Button size="sm" variant="ghost" onClick={() => void rf.fitView({ duration: 200, padding: 0.2 })}>Fit</Button>
            </Flex>
          </Box>
          <Box w="360px" borderLeftWidth="1px" borderColor="border.muted" overflowY="auto" flexShrink={0}>
            <Inspector
              node={selectedNode}
              edge={selectedEdge}
              nodes={nodes}
              registry={registry}
              issues={issues}
              onStep={patchStep}
              onContent={patchContent}
              onStage={patchStage}
              onParent={setParent}
              onConnector={setConnector}
              onDelete={deleteSelected}
            />
          </Box>
        </Flex>
      </Flex>

      <Dialog.Root open={confirm !== null} onOpenChange={(e) => !e.open && setConfirm(null)} role="alertdialog">
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content>
              <Dialog.Header>
                <Dialog.Title>Publish with steps that are not on the route?</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Text mb="3">These steps are not connected to the route. Readers will not see them.</Text>
                <Stack gap="1" as="ul" pl="5">
                  {(confirm ?? []).map((id) => (
                    <li key={id}>{(nodes.find((n) => n.id === id)?.data as StepData | undefined)?.content.title ?? id}</li>
                  ))}
                </Stack>
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" onClick={() => setConfirm(null)}>Keep editing</Button>
                <Button onClick={() => void publish(true)}>Publish anyway</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </RegistryProvider>
  )
}

/**
 * The roadmap editor. Wraps the canvas in the React Flow provider.
 */
export function Editor(props: EditorProps) {
  return (
    <ReactFlowProvider>
      <EditorInner {...props} />
    </ReactFlowProvider>
  )
}

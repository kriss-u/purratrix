'use client'

import {
  addEdge,
  Background,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './editor.css'
import { Badge, Box, Button, Checkbox, Dialog, Flex, Portal, Stack, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { compileRoadmap, parseRoadmapDoc, RoadmapDoc, type CompileIssue, type Registry, type RoadmapDocT } from '@ecm/graph-core'
import NextLink from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { graphql } from '@/gql'
import { Logo } from '../Logo'
import { CONTAINER_TYPES, defaultSize, docToFlow, edgeStyle, flowToDoc, makeFlowEdge, type FlowEdge, type FlowNode, type StepData } from './convert'
import { Inspector } from './Inspector'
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
 * The editor canvas with palette, inspector, autosave and publish. Must sit inside a ReactFlowProvider.
 */
function EditorInner(props: EditorProps) {
  const { registry, roadmapId } = props
  const rf = useReactFlow<FlowNode, FlowEdge>()
  const startDoc = useMemo(() => parseRoadmapDoc(props.doc), [props.doc])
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
          const data = { ...n.data, ...patch }
          return { ...n, data, width: data.w, height: data.h, zIndex: CONTAINER_TYPES.includes(data.typeKey) ? 0 : 1 }
        }),
      ),
    [setNodes],
  )

  const patchContent = useCallback(
    (id: string, patch: Partial<StepData['content']>) =>
      setNodes((ns) =>
        ns.map((n) => (n.id === id && n.data.kind === 'step' ? { ...n, data: { ...n.data, content: { ...n.data.content, ...patch } } } : n)),
      ),
    [setNodes],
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
    (typeKey: string) => {
      const spec = registry.nodes[typeKey]
      const [w, h] = defaultSize(typeKey)
      const center = rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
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

  const addStage = useCallback(() => {
    const center = rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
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

  const onConnect = useCallback(
    (c: Connection) =>
      setEdges((es) =>
        es.some((e) => e.source === c.source && e.target === c.target)
          ? es
          : addEdge(makeFlowEdge({ id: newId('e'), source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? undefined, targetHandle: c.targetHandle ?? undefined, connectorKey: 'route' }, registry), es),
      ),
    [setEdges, registry],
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

  const issues = serverIssues && status === 'saved' ? serverIssues : local.issues
  const specs = Object.values(registry.nodes)

  return (
    <RegistryProvider value={registry}>
      <Flex direction="column" h="100vh">
        <Flex h="56px" px="4" align="center" justify="space-between" borderBottomWidth="1px" borderColor="gray.200" flexShrink={0}>
          <Flex align="center" gap="4">
            <Logo href="/admin" />
            <Button asChild size="sm" variant="ghost">
              <NextLink href="/admin">Back to roadmaps</NextLink>
            </Button>
            <Text fontWeight="semibold">{props.program}, {props.degree}</Text>
            <Badge variant="outline" borderColor="black" color="black">{published ? 'Published, editing draft' : 'Draft'}</Badge>
          </Flex>
          <Flex align="center" gap="4">
            <Text fontSize="sm" color={status === 'conflict' || status === 'error' || status === 'invalid' ? 'red.700' : 'gray.700'} aria-live="polite">
              {STATUS_TEXT[status]}
            </Text>
            <Checkbox.Root checked={snap} onCheckedChange={(e) => setSnap(!!e.checked)}>
              <Checkbox.HiddenInput />
              <Checkbox.Control />
              <Checkbox.Label fontSize="sm">Snap to grid</Checkbox.Label>
            </Checkbox.Root>
            {published && (
              <Button asChild size="sm" variant="outline">
                <NextLink href={`/programs/${props.slug}`} target="_blank">View live</NextLink>
              </Button>
            )}
            <Button size="sm" bg="black" color="white" _hover={{ bg: 'gray.800' }} loading={publishState.loading} onClick={() => void publish(false)} disabled={status === 'conflict'}>
              Publish
            </Button>
          </Flex>
        </Flex>
        {banner && (
          <Flex role="status" px="4" py="2" gap="2" fontSize="sm" borderBottomWidth="1px" borderColor={banner.tone === 'ok' ? 'gray.300' : 'red.600'} bg={banner.tone === 'ok' ? 'gray.50' : 'red.50'} color={banner.tone === 'ok' ? 'black' : 'red.900'}>
            <Box as="span" aria-hidden fontWeight="bold">{banner.tone === 'ok' ? '✓' : '!'}</Box>
            {banner.text}
          </Flex>
        )}
        <Flex flex="1" minH="0">
          <Box w="220px" borderRightWidth="1px" borderColor="gray.200" overflowY="auto" p="3" flexShrink={0}>
            <Text fontSize="xs" fontWeight="semibold" letterSpacing="0.06em" color="gray.700" mb="2">ADD TO CANVAS</Text>
            <Stack gap="2">
              {specs.map((s) => (
                <Button key={s.key} size="sm" variant="outline" justifyContent="flex-start" onClick={() => addStep(s.key)}>
                  <Box as="span" w="14px" h="14px" borderRadius="sm" borderWidth="2px" borderColor={s.border === 'none' ? 'gray.300' : s.border} bg={s.fill === 'transparent' ? 'white' : s.fill} flexShrink={0} />
                  {s.name}
                </Button>
              ))}
              <Button size="sm" variant="outline" justifyContent="flex-start" onClick={addStage}>
                <Box as="span" w="4px" h="14px" bg="black" flexShrink={0} mx="5px" />
                Stage divider
              </Button>
            </Stack>
          </Box>
          <Box flex="1" minW="0" bg="#F8FAFC">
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
              <Background gap={10} color="#E2E8F0" />
              <Controls />
              <MiniMap pannable zoomable />
            </ReactFlow>
          </Box>
          <Box w="320px" borderLeftWidth="1px" borderColor="gray.200" overflowY="auto" flexShrink={0}>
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
                <Button bg="black" color="white" onClick={() => void publish(true)}>Publish anyway</Button>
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

'use client'

import { useApolloClient, useMutation, useQuery } from '@apollo/client/react'
import { Badge, Box, Button, Checkbox, CloseButton, Code, Drawer, Field, Flex, HStack, Input, Portal, Stack, Switch, Text, Textarea } from '@chakra-ui/react'
import { routeSteps, type RoadmapDocT } from '@purratrix/graph-core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { graphql } from '@/gql'
import { useRegistry } from '../RegistryContext'
import { SourceRecheck } from './SourceRecheck'

/**
 * Whether the assistant is set up, and how many runs are left today. The editor asks it to decide whether to show the Assistant button.
 *
 * @internal
 */
export const AssistantStatusQuery = graphql(`
  query AssistantStatus {
    assistantStatus {
      enabled
      agents
      mcpUrl
      model
      maxRunsPerDay
      runsToday
    }
  }
`)

const PanelQuery = graphql(`
  query AssistantPanel($roadmapId: PublicID!) {
    assistantStatus {
      enabled
      agents
      mcpUrl
      model
      maxRunsPerDay
      runsToday
    }
    roadmapSources(roadmapId: $roadmapId) {
      id
      kind
      name
      url
      pages
      chars
      checkError
    }
    assistantRuns(roadmapId: $roadmapId) {
      id
      kind
      status
      instruction
      summary
      errorMessage
      createdAt
      tokensIn
      tokensOut
    }
  }
`)

const RunQuery = graphql(`
  query AssistantRunReview($id: PublicID!) {
    assistantRun(id: $id) {
      id
      kind
      status
      summary
      changes {
        added
        changed
        removed {
          nodeId
          title
        }
        moved
        stages {
          stageId
          change
          label
          was
          atNodeId
        }
      }
      errorMessage
      proposalDoc
      proposedConfig {
        id
        kind
        key
        name
        detail
        why
      }
      citations {
        nodeId
        source
        sourceName
        page
        quote
      }
    }
  }
`)

const AddUrl = graphql(`
  mutation AddUrlSource($roadmapId: PublicID!, $url: String!) {
    addUrlSource(roadmapId: $roadmapId, url: $url) {
      id
    }
  }
`)
const RemoveSource = graphql(`
  mutation RemoveSource($roadmapId: PublicID!, $id: PublicID!) {
    removeSource(roadmapId: $roadmapId, id: $id)
  }
`)
const StartDraft = graphql(`
  mutation StartAssistantDraft($roadmapId: PublicID!, $instruction: String) {
    startAssistantDraft(roadmapId: $roadmapId, instruction: $instruction) {
      id
      status
    }
  }
`)
const StartRevise = graphql(`
  mutation StartAssistantRevise($roadmapId: PublicID!, $instruction: String!) {
    startAssistantRevise(roadmapId: $roadmapId, instruction: $instruction) {
      id
      status
    }
  }
`)
const StopRun = graphql(`
  mutation StopAssistantRun($id: PublicID!) {
    stopAssistantRun(id: $id) {
      id
      status
    }
  }
`)
const EventsQuery = graphql(`
  query AssistantRunEvents($id: PublicID!, $after: String) {
    assistantRunEvents(id: $id, after: $after) {
      cursor
      events {
        id
        type
        text
        ok
        n
      }
    }
  }
`)
const ApplyRun = graphql(`
  mutation ApplyAssistantRun($id: PublicID!, $baseRev: Int!, $accept: [String!]) {
    applyAssistantRun(id: $id, baseRev: $baseRev, accept: $accept)
  }
`)
const DiscardRun = graphql(`
  mutation DiscardAssistantRun($id: PublicID!) {
    discardAssistantRun(id: $id) {
      id
      status
    }
  }
`)

/** The API's limit for one source (see apps/api/src/sources/extract.ts). */
const MAX_SOURCE_BYTES = 20 * 1024 * 1024

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

/** What the `AssistantPanel` takes. */
export type AssistantPanelProps = {
  /** Whether the panel is open. */
  open: boolean
  /** Closes it. */
  onClose: () => void
  /** The roadmap's public id. */
  roadmapId: string
  /** Saves what the editor has not saved yet and returns the draft's rev, so a proposal is applied over exactly what the editor shows. */
  prepareApply: () => Promise<number>
  /** The draft changed on the server: reload the editor. */
  onApplied: () => void
  /** Draws a run's proposal over the canvas (null takes it away); `canvasRunId` is the one shown now. */
  onShowOnCanvas: (run: CanvasRun) => void
  /** The run whose proposal is drawn over the canvas now. */
  canvasRunId: string | null
}

/** A run whose proposal is drawn over the canvas; null for none. */
export type CanvasRun = {
  /** The run's public id. */
  id: string
  /** Whether it is still working, so the overlay keeps looking for a newer working copy. */
  live: boolean
  /** Whether it replaces the whole roadmap (a draft run), so nothing is marked as added or changed. */
  replaces: boolean
} | null

/**
 * The authoring assistant, beside the editor: the roadmap's sources, a request box with two ways to use it (change the draft, or draft it afresh from
 * the sources), what the assistant is doing while it works, and the review of what came back. The panel doesn't cover the canvas, so the proposal can
 * be watched there as it grows. A proposal changes nothing until it is applied, and applying puts it in the draft only; publishing stays the editor's
 * own step.
 */
export function AssistantPanel({ open, onClose, roadmapId, prepareApply, onApplied, onShowOnCanvas, canvasRunId }: AssistantPanelProps) {
  const { data, refetch } = useQuery(PanelQuery, { variables: { roadmapId }, skip: !open, fetchPolicy: 'network-only' })
  const [addUrl, addUrlState] = useMutation(AddUrl)
  const [removeSource] = useMutation(RemoveSource)
  const [startDraft, startState] = useMutation(StartDraft)
  const [startRevise, reviseState] = useMutation(StartRevise)
  const [stopRun, stopState] = useMutation(StopRun)
  const [url, setUrl] = useState('')
  const [instruction, setInstruction] = useState('')
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const sources = data?.roadmapSources ?? []
  const runs = data?.assistantRuns ?? []
  const latest = runs[0]
  const working = latest && (latest.status === 'queued' || latest.status === 'running')
  const status = data?.assistantStatus

  // While a run is queued or running, look again every two seconds.
  useEffect(() => {
    if (!open || !working) return
    const timer = setInterval(() => void refetch(), 2000)
    return () => clearInterval(timer)
  }, [open, working, refetch])

  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    setUploading(true)
    setMessage(null)
    try {
      for (const file of Array.from(files)) {
        // Checked here too, so a big file is refused at once instead of after it has been sent.
        if (file.size > MAX_SOURCE_BYTES) {
          setMessage({ tone: 'error', text: `${file.name}: Sources can be up to 20 MB.` })
          break
        }
        const form = new FormData()
        form.append('file', file)
        const res = await fetch(`/uploads/source?roadmapId=${encodeURIComponent(roadmapId)}`, { method: 'POST', body: form, headers: { 'x-purratrix-upload': '1' }, credentials: 'same-origin' })
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { message?: string } | null
          setMessage({ tone: 'error', text: `${file.name}: ${body?.message ?? (res.status === 413 ? 'Sources can be up to 20 MB.' : 'Could not add this file.')}` })
          break
        }
      }
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
      void refetch()
    }
  }

  const fetchUrl = async () => {
    setMessage(null)
    try {
      await addUrl({ variables: { roadmapId, url } })
      setUrl('')
      void refetch()
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) })
    }
  }

  const start = async (kind: 'draft' | 'revise') => {
    setMessage(null)
    try {
      // A revision works from the saved draft, so what the editor shows is saved first.
      if (kind === 'revise') await prepareApply()
      const r =
        kind === 'revise'
          ? (await startRevise({ variables: { roadmapId, instruction: instruction.trim() } })).data?.startAssistantRevise
          : (await startDraft({ variables: { roadmapId, instruction: instruction.trim() || null } })).data?.startAssistantDraft
      if (r) onShowOnCanvas({ id: r.id, live: true, replaces: kind === 'draft' })
      void refetch()
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) })
    }
  }

  // The canvas follows the run it shows: live while it works, then the finished proposal; it goes away when the run is discarded or applied.
  useEffect(() => {
    if (!canvasRunId || !latest || latest.id !== canvasRunId) return
    if (latest.status === 'ready' || latest.status === 'queued' || latest.status === 'running') onShowOnCanvas({ id: latest.id, live: !!working, replaces: latest.kind === 'draft' })
    else onShowOnCanvas(null)
  }, [canvasRunId, latest, working, onShowOnCanvas])
  const showing = !!latest && canvasRunId === latest.id
  const canvasSwitch = latest && (working || latest.status === 'ready') && (
    <Switch.Root size="sm" checked={showing} onCheckedChange={(e) => onShowOnCanvas(e.checked ? { id: latest.id, live: !!working, replaces: latest.kind === 'draft' } : null)}>
      <Switch.HiddenInput />
      <Switch.Control />
      <Switch.Label fontSize="sm">Show on canvas</Switch.Label>
    </Switch.Root>
  )

  return (
    // Not modal and without a backdrop: the canvas beside it stays visible, to watch the proposal on it.
    <Drawer.Root open={open} onOpenChange={(e) => !e.open && onClose()} size="sm" modal={false} closeOnInteractOutside={false} preventScroll={false} trapFocus={false}>
      <Portal>
        {/* Below the editor's header (56px), so Publish and the other header buttons stay in reach. */}
        <Drawer.Positioner pointerEvents="none" top="56px">
          <Drawer.Content pointerEvents="auto" boxShadow="lg" h="calc(100dvh - 56px)" maxH="calc(100dvh - 56px)">
            <Drawer.Header>
              <Drawer.Title>Assistant</Drawer.Title>
              <Drawer.CloseTrigger asChild>
                <CloseButton size="sm" />
              </Drawer.CloseTrigger>
            </Drawer.Header>
            <Drawer.Body>
              <Stack gap="6">
                <Text fontSize="sm" color="fg.muted">
                  {status?.enabled
                    ? 'Ask the assistant to change the draft, or to draft the whole roadmap from the documents it is based on. '
                    : 'Changes proposed by your own AI agent appear here for you to review. '}
                  You review what is proposed; nothing changes until you apply it, and applying only changes the draft: you still publish it yourself.
                  {status?.enabled && status.model && ` Model: ${status.model}. ${status.runsToday} of ${status.maxRunsPerDay} runs used today.`}
                </Text>
                {status?.agents && status.mcpUrl && (
                  <Text fontSize="sm" color="fg.muted">
                    To work with your own agent (Claude Code, Claude Desktop, VS Code and others), add the MCP server{' '}
                    <Code fontSize="xs" wordBreak="break-all">
                      {status.mcpUrl}
                    </Code>{' '}
                    to it and sign in when it asks. Its changes come here as a proposal.
                  </Text>
                )}

                <Stack gap="3">
                  <Text fontWeight="semibold">Sources</Text>
                  {sources.length === 0 && <Text fontSize="sm" color="fg.muted">None yet. Add PDF, Word, Markdown or text files, or web pages.</Text>}
                  <Stack gap="1" as="ol" pl="5">
                    {sources.map((s, i) => (
                      <li key={s.id}>
                        <Flex align="center" gap="2">
                          <Text fontSize="sm" flex="1" truncate title={s.url ?? s.name}>
                            {i + 1}. {s.name}
                          </Text>
                          {s.checkError && (
                            <Text fontSize="xs" color="fg.error" whiteSpace="nowrap" title="The last check could not fetch or read this page. The text from before is kept.">
                              Not read at last check
                            </Text>
                          )}
                          <Text fontSize="xs" color="fg.muted" whiteSpace="nowrap">
                            {s.pages > 1 ? `${s.pages} pages` : `${Math.max(1, Math.round(s.chars / 1000))}k characters`}
                          </Text>
                          <Button size="xs" variant="ghost" onClick={() => void removeSource({ variables: { roadmapId, id: s.id } }).then(() => refetch())} aria-label={`Remove ${s.name}`}>
                            Remove
                          </Button>
                        </Flex>
                      </li>
                    ))}
                  </Stack>
                  <input ref={fileInput} type="file" multiple hidden accept=".pdf,.docx,.md,.markdown,.txt,.html,.htm,application/pdf,text/plain,text/markdown,text/html" onChange={(e) => void upload(e.target.files)} />
                  <HStack>
                    <Button size="sm" variant="outline" loading={uploading} onClick={() => fileInput.current?.click()}>
                      Add files
                    </Button>
                  </HStack>
                  <HStack as="form" onSubmit={(e) => (e.preventDefault(), void fetchUrl())}>
                    <Input size="sm" placeholder="https://… a web page or document" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={2000} aria-label="Web address to add" />
                    <Button size="sm" variant="outline" type="submit" loading={addUrlState.loading} disabled={!url.trim()}>
                      Add page
                    </Button>
                  </HStack>
                  {status?.enabled && sources.some((s) => s.kind === 'url') && <SourceRecheck roadmapId={roadmapId} onRunStarted={() => void refetch()} />}
                </Stack>

                <Stack gap="3" display={status?.enabled ? undefined : 'none'}>
                  <Field.Root>
                    <Field.Label>What should the assistant do?</Field.Label>
                    <Textarea
                      size="sm"
                      rows={3}
                      maxLength={2000}
                      value={instruction}
                      onChange={(e) => setInstruction(e.target.value)}
                      placeholder="For example: add the qualifying exam deadline from the handbook, and make the waiver an alternative task"
                    />
                    <Field.HelperText>Revise changes only what you ask. Draft from sources writes the whole roadmap again, and your note is optional.</Field.HelperText>
                  </Field.Root>
                  <HStack>
                    <Button size="sm" onClick={() => void start('revise')} loading={reviseState.loading} disabled={!instruction.trim() || !!working}>
                      Revise the draft
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void start('draft')} loading={startState.loading} disabled={!sources.length || !!working}>
                      Draft from sources
                    </Button>
                  </HStack>
                  {message && (
                    <Text fontSize="sm" color={message.tone === 'error' ? 'fg.error' : 'fg.muted'} role={message.tone === 'error' ? 'alert' : undefined}>
                      {message.text}
                    </Text>
                  )}
                </Stack>

                {latest && (working || latest.status === 'ready' || latest.status === 'failed') && (
                  <Stack gap="2" borderTopWidth="1px" pt="4">
                    <Flex align="center" gap="3" wrap="wrap">
                      <Text fontWeight="semibold" flex="1">
                        {working ? WORKING[latest.kind] ?? 'Working…' : DONE[latest.kind] ?? 'What the assistant did'}
                      </Text>
                      {canvasSwitch}
                      {working && (
                        <Button size="xs" variant="outline" colorPalette="red" loading={stopState.loading} onClick={() => void stopRun({ variables: { id: latest.id } }).then(() => refetch())}>
                          Stop
                        </Button>
                      )}
                    </Flex>
                    <Activity runId={latest.id} live={!!working} />
                  </Stack>
                )}
                {latest?.status === 'failed' && (
                  <Text fontSize="sm" color="fg.error" role="alert">
                    The last run did not finish. {latest.errorMessage}
                  </Text>
                )}
                {latest?.status === 'ready' && <Review runId={latest.id} prepareApply={prepareApply} onApplied={onApplied} onDiscarded={() => void refetch()} />}
              </Stack>
            </Drawer.Body>
          </Drawer.Content>
        </Drawer.Positioner>
      </Portal>
    </Drawer.Root>
  )
}

/** The heading over a run while it works, by kind. */
const WORKING: Record<string, string> = {
  draft: 'Drafting from the sources…',
  revise: 'Revising the draft…',
  recheck: 'Checking the roadmap against the changed pages…',
  agent: 'An agent is editing a copy of the draft…',
}

/** The heading over a finished run's proposal, by kind. */
const DONE: Record<string, string> = {
  recheck: 'Changes from the web pages',
  agent: 'Changes from an agent',
}

type RunEvent = { id: string; type: string; text?: string | null; ok?: boolean | null; n?: number | null }

/**
 * What a run is doing, as it happens: what it is reading, the model's own words, each edit (and edits it was refused), the steps of a draft as they are
 * written, and tokens so far. It asks for newer events every second while the run works, and once more when it ends. Everything is shown as text.
 */
function Activity({ runId, live }: { runId: string; live: boolean }) {
  const client = useApolloClient()
  const [events, setEvents] = useState<RunEvent[]>([])
  const cursor = useRef<string | null>(null)
  const list = useRef<HTMLDivElement>(null)

  const shownRun = useRef(runId)
  useEffect(() => {
    if (shownRun.current !== runId) {
      shownRun.current = runId
      setEvents([])
      cursor.current = null
    }
    // An answer that arrives after this effect is cleaned up (another run, or the run ended) is dropped, and events already shown are never added twice.
    let alive = true
    let busy = false
    const tick = async () => {
      if (busy) return
      busy = true
      try {
        const r = await client.query({ query: EventsQuery, variables: { id: runId, after: cursor.current }, fetchPolicy: 'no-cache' })
        const page = r.data?.assistantRunEvents
        if (!alive || !page?.events.length) return
        cursor.current = page.cursor ?? cursor.current
        setEvents((old) => {
          const seen = new Set(old.map((e) => e.id))
          return [...old, ...page.events.filter((e) => !seen.has(e.id))].slice(-400)
        })
      } catch {
        // A missed look is made up by the next one.
      } finally {
        busy = false
      }
    }
    void tick()
    const timer = live ? setInterval(() => void tick(), 1000) : undefined
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [client, runId, live])
  // Keep the newest line in view while the run works.
  useEffect(() => {
    if (live && list.current) list.current.scrollTop = list.current.scrollHeight
  }, [events, live])

  // The model's text arrives in pieces: consecutive pieces read as one paragraph.
  const lines: { key: string; kind: string; text: string; ok?: boolean | null }[] = []
  let tokens: number | null = null
  for (const e of events) {
    if (e.type === 'usage') tokens = e.n ?? tokens
    // A failure is said once, below the list, with what to do about it.
    else if (e.type === 'preview' || e.type === 'failed') continue
    else if (e.type === 'text' && lines.at(-1)?.kind === 'text') lines.at(-1)!.text += e.text ?? ''
    else if (e.text) lines.push({ key: e.id, kind: e.type, text: e.text, ok: e.ok })
  }

  if (!lines.length && !live) return null
  return (
    <Stack gap="1">
      <Box ref={list} maxH="260px" overflowY="auto" borderWidth="1px" borderRadius="md" p="2" bg="bg.subtle" fontSize="xs">
        {!lines.length && <Text color="fg.muted">Waiting for the model…</Text>}
        {lines.map((l) =>
          l.kind === 'text' ? (
            <Text key={l.key} whiteSpace="pre-wrap" my="1">
              {l.text.trim()}
            </Text>
          ) : (
            <Text key={l.key} color={l.ok === false || l.kind === 'failed' ? 'fg.error' : l.kind === 'status' ? 'fg.muted' : undefined}>
              {l.kind === 'tool' ? (l.ok === false ? '✗ ' : '✓ ') : l.kind === 'step' ? '+ ' : ''}
              {l.text}
            </Text>
          ),
        )}
      </Box>
      {tokens !== null && (
        <Text fontSize="xs" color="fg.muted">
          About {tokens.toLocaleString()} tokens so far.
        </Text>
      )}
    </Stack>
  )
}

type Cite = { nodeId: string; source: number; sourceName: string; page?: number | null; quote?: string | null }

/** A proposal laid out as stages, steps and their tasks, with what each came from, and the configuration it needs. */
function Review({ runId, prepareApply, onApplied, onDiscarded }: { runId: string; prepareApply: () => Promise<number>; onApplied: () => void; onDiscarded: () => void }) {
  const { data } = useQuery(RunQuery, { variables: { id: runId }, fetchPolicy: 'network-only' })
  const [apply, applyState] = useMutation(ApplyRun)
  const [discard, discardState] = useMutation(DiscardRun)
  const [accepted, setAccepted] = useState<Set<string> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const run = data?.assistantRun
  const config = run?.proposedConfig ?? []
  const accept = accepted ?? new Set(config.map((c) => c.id))

  const outline = useMemo(() => {
    const doc = run?.proposalDoc as RoadmapDocT | null | undefined
    if (!doc) return []
    const byId = new Map(doc.nodes.map((n) => [n.id, n]))
    const cites = new Map<string, Cite[]>()
    for (const c of (run?.citations ?? []) as Cite[]) cites.set(c.nodeId, [...(cites.get(c.nodeId) ?? []), c])
    const stageAt = new Map<string, string>()
    for (const s of doc.stages) {
      const target = s.connectorId?.startsWith('lead:start:') ? s.connectorId.slice('lead:start:'.length) : doc.edges.find((e) => e.id === s.connectorId)?.target
      if (target) stageAt.set(target, s.label)
    }
    // The route, in order, from the first step along route connectors.
    const next = new Map(doc.edges.filter((e) => e.connectorKey === 'route').map((e) => [e.source, e.target]))
    const tasksOf = (stepId: string) => {
      const group = doc.edges.find((e) => e.source === stepId && e.connectorKey === 'dotted')?.target
      return group ? doc.nodes.filter((n) => n.parentId === group) : []
    }
    const steps = []
    const seen = new Set<string>()
    for (let id: string | undefined = doc.rootNodeId; id && !seen.has(id); id = next.get(id)) {
      seen.add(id)
      const n = byId.get(id)
      if (n) steps.push({ node: n, stage: stageAt.get(id), cites: cites.get(id) ?? [], tasks: tasksOf(id).map((t) => ({ node: t, cites: cites.get(t.id) ?? [] })) })
    }
    return steps
  }, [run])

  if (!run) return null
  // Everything but a draft from sources changes the existing draft, so it is shown as a list of changes.
  const isRevision = run.kind !== 'draft'
  const toggle = (id: string, on: boolean) => {
    const next = new Set(accept)
    if (on) next.add(id)
    else next.delete(id)
    setAccepted(next)
  }
  const doApply = async () => {
    setError(null)
    try {
      const rev = await prepareApply()
      await apply({ variables: { id: run.id, baseRev: rev, accept: [...accept] } })
      onApplied()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <Stack gap="4" borderTopWidth="1px" pt="4">
      <Text fontWeight="semibold">Proposal</Text>
      {run.summary && (
        <Text fontSize="sm" whiteSpace="pre-line">
          {run.summary}
        </Text>
      )}
      {isRevision && run.changes && <Changes doc={run.proposalDoc as RoadmapDocT} changes={run.changes} citations={(run.citations ?? []) as Cite[]} />}
      <Stack gap="3" as="ol" pl="5" display={isRevision ? 'none' : undefined}>
        {outline.map(({ node, stage, cites, tasks }) => (
          <li key={node.id}>
            {stage && (
              <Badge size="sm" mb="1">
                {stage}
              </Badge>
            )}
            <Text fontSize="sm" fontWeight="semibold">
              {node.content.title}
            </Text>
            {node.content.details && (
              <Text fontSize="xs" color="fg.muted" whiteSpace="pre-line">
                {node.content.details}
              </Text>
            )}
            <Facts node={node} cites={cites} />
            {tasks.length > 0 && (
              <Stack gap="1" as="ul" pl="4" mt="1">
                {tasks.map((t) => (
                  <li key={t.node.id}>
                    <Text fontSize="xs">
                      {t.node.content.title} <Text as="span" color="fg.muted">({t.node.typeKey})</Text>
                    </Text>
                    <Facts node={t.node} cites={t.cites} />
                  </li>
                ))}
              </Stack>
            )}
          </li>
        ))}
      </Stack>
      {config.length > 0 && (
        <Stack gap="2">
          <Text fontSize="sm" fontWeight="semibold">
            It also needs these, which the site does not have yet
          </Text>
          <Text fontSize="xs" color="fg.muted">
            Ticked ones are created when you apply. Steps that rely on an unticked one lose that condition or deadline.
          </Text>
          {config.map((c) => (
            <Checkbox.Root key={c.id} checked={accept.has(c.id)} onCheckedChange={(e) => toggle(c.id, !!e.checked)} alignItems="flex-start">
              <Checkbox.HiddenInput />
              <Checkbox.Control mt="0.5" />
              <Checkbox.Label>
                <Text fontSize="sm">
                  {c.kind === 'attribute' ? 'Attribute' : c.kind === 'deadline' ? 'Kind of deadline' : 'Period'}: {c.name} <Text as="span" color="fg.muted">({c.key})</Text>
                </Text>
                {c.detail && <Text fontSize="xs" color="fg.muted">{c.detail}</Text>}
                {c.why && <Text fontSize="xs" color="fg.muted">Why: {c.why}</Text>}
              </Checkbox.Label>
            </Checkbox.Root>
          ))}
        </Stack>
      )}
      <Text fontSize="xs" color="fg.muted">
        {isRevision
          ? 'Applying puts these changes in the draft. It works only if the draft has not changed since you asked; Discard draft still takes you back to the published version.'
          : 'Applying replaces everything in the draft with this proposal. Your unsaved changes are saved first, and Discard draft still takes you back to the published version.'}
      </Text>
      {error && (
        <Text fontSize="sm" color="fg.error" role="alert">
          {error}
        </Text>
      )}
      <HStack>
        <Button size="sm" onClick={() => void doApply()} loading={applyState.loading}>
          Apply to draft
        </Button>
        <Button size="sm" variant="outline" loading={discardState.loading} onClick={() => void discard({ variables: { id: run.id } }).then(onDiscarded)}>
          Discard proposal
        </Button>
      </HStack>
    </Stack>
  )
}

/** A revision's changes, as the review query returns them. */
type RunChanges = {
  added: string[]
  changed: string[]
  removed: { nodeId: string; title: string }[]
  moved: string[]
  stages: { stageId: string; change: string; label: string; was?: string | null; atNodeId?: string | null }[]
}

/**
 * A revision's changes: what it adds, changes and removes, each with its facts and sources, then the steps it moves along the route and the stages it
 * adds, renames or removes. Titles are editor and model text, shown as text.
 */
function Changes({ doc, changes, citations }: { doc: RoadmapDocT; changes: RunChanges; citations: Cite[] }) {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  const cites = (id: string) => citations.filter((c) => c.nodeId === id)
  const route = routeSteps(doc).map((n) => n.id)
  const title = (id: string | null | undefined) => (id && byId.get(id)?.content.title) || '(untitled)'
  const place = (id: string) => {
    const i = route.indexOf(id)
    return i < 0 ? 'off the route' : i === 0 ? 'now first' : `now after ${title(route[i - 1])}`
  }
  const stageLine = (c: RunChanges['stages'][number]) => {
    const at = c.atNodeId && byId.has(c.atNodeId) ? `, at ${title(c.atNodeId)}` : ''
    if (c.change === 'added') return `New stage “${c.label}”${at}`
    if (c.change === 'renamed') return `“${c.was ?? ''}” renamed to “${c.label}”${at}`
    return `Stage “${c.label}” removed${at}`
  }
  const nothing = !changes.added.length && !changes.changed.length && !changes.removed.length && !changes.moved.length && !changes.stages.length
  const group = (label: string, ids: string[], color: string) =>
    ids.length > 0 && (
      <Stack gap="1">
        <Text fontSize="sm" fontWeight="semibold" color={color}>
          {label} ({ids.length})
        </Text>
        <Stack gap="2" as="ul" pl="5">
          {ids.map((id) => {
            const n = byId.get(id)
            return (
              n && (
                <li key={id}>
                  <Text fontSize="sm">
                    {n.content.title} <Text as="span" color="fg.muted">({n.typeKey})</Text>
                  </Text>
                  <Facts node={n} cites={cites(id)} />
                </li>
              )
            )
          })}
        </Stack>
      </Stack>
    )
  return (
    <Stack gap="3">
      {nothing && <Text fontSize="sm" color="fg.muted">No steps, tasks or stages change; only where things sit on the canvas.</Text>}
      {group('Added', changes.added, 'green.fg')}
      {group('Changed', changes.changed, 'orange.fg')}
      {changes.moved.length > 0 && (
        <Stack gap="1">
          <Text fontSize="sm" fontWeight="semibold" color="blue.fg">
            Moved ({changes.moved.length})
          </Text>
          <Stack gap="1" as="ul" pl="5">
            {changes.moved.map((id) => (
              <li key={id}>
                <Text fontSize="sm">
                  {title(id)} <Text as="span" color="fg.muted">({place(id)})</Text>
                </Text>
              </li>
            ))}
          </Stack>
        </Stack>
      )}
      {changes.stages.length > 0 && (
        <Stack gap="1">
          <Text fontSize="sm" fontWeight="semibold" color="purple.fg">
            Stages ({changes.stages.length})
          </Text>
          <Stack gap="1" as="ul" pl="5">
            {changes.stages.map((c) => (
              <li key={c.stageId}>
                <Text fontSize="sm">{stageLine(c)}</Text>
              </li>
            ))}
          </Stack>
        </Stack>
      )}
      {changes.removed.length > 0 && (
        <Stack gap="1">
          <Text fontSize="sm" fontWeight="semibold" color="red.fg">
            Removed ({changes.removed.length})
          </Text>
          <Stack gap="1" as="ul" pl="5">
            {changes.removed.map((r) => (
              <li key={r.nodeId}>
                <Text fontSize="sm" textDecoration="line-through">
                  {r.title || '(untitled)'}
                </Text>
              </li>
            ))}
          </Stack>
        </Stack>
      )}
    </Stack>
  )
}

/**
 * A step's condition, deadline and sources, in one muted line each, by the names the site uses (a key the site doesn't have yet, from a proposal, shows
 * as the key). All of it is shown as text, never as markup.
 */
function Facts({ node, cites }: { node: RoadmapDocT['nodes'][number]; cites: Cite[] }) {
  const registry = useRegistry()
  const when = node.content.condition
    .map((c) => {
      const a = registry.attributes?.[c.facet]
      const values = c.values.map((v) => a?.values?.[v] ?? v).join(' or ')
      return `${a?.name ?? c.facet} ${c.op === 'isNot' ? 'is not' : c.op === 'lt' ? 'is under' : c.op === 'gte' ? 'is at least' : 'is'} ${values}`
    })
    .join(' and ')
  const kind = (node.content.deadline as { type?: string } | undefined)?.type
  const deadline = kind && (registry.deadlineTypes?.[kind]?.name ?? kind)
  return (
    <>
      {when && <Text fontSize="xs" color="fg.muted">Only when {when}</Text>}
      {deadline && <Text fontSize="xs" color="fg.muted">Deadline: {deadline}</Text>}
      {cites.map((c, i) => (
        <Text key={i} fontSize="xs" color="fg.muted">
          From {c.sourceName}
          {c.page ? `, page ${c.page}` : ''}
          {c.quote ? `: “${c.quote}”` : ''}
        </Text>
      ))}
    </>
  )
}


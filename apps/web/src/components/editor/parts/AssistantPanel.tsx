'use client'

import { useMutation, useQuery } from '@apollo/client/react'
import { Badge, Box, Button, Checkbox, CloseButton, Drawer, Field, Flex, HStack, Input, Portal, Stack, Text, Textarea } from '@chakra-ui/react'
import type { RoadmapDocT } from '@purratrix/graph-core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { graphql } from '@/gql'
import { useRegistry } from '../RegistryContext'

export const AssistantStatusQuery = graphql(`
  query AssistantStatus {
    assistantStatus {
      enabled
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
    }
    assistantRuns(roadmapId: $roadmapId) {
      id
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
      status
      summary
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

type Props = {
  open: boolean
  onClose: () => void
  roadmapId: string
  /** Saves what the editor has not saved yet and returns the draft's rev, so a proposal is applied over exactly what the editor shows. */
  prepareApply: () => Promise<number>
  /** The draft changed on the server: reload the editor. */
  onApplied: () => void
}

/**
 * The authoring assistant, beside the editor: the roadmap's sources, a button that asks for a draft from them, and the review of what came back. A
 * proposal changes nothing until it is applied, and applying puts it in the draft only; publishing stays the editor's own step.
 */
export function AssistantPanel({ open, onClose, roadmapId, prepareApply, onApplied }: Props) {
  const { data, refetch } = useQuery(PanelQuery, { variables: { roadmapId }, skip: !open, fetchPolicy: 'network-only' })
  const [addUrl, addUrlState] = useMutation(AddUrl)
  const [removeSource] = useMutation(RemoveSource)
  const [startDraft, startState] = useMutation(StartDraft)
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

  const start = async () => {
    setMessage(null)
    try {
      await startDraft({ variables: { roadmapId, instruction: instruction.trim() || null } })
      void refetch()
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) })
    }
  }

  return (
    <Drawer.Root open={open} onOpenChange={(e) => !e.open && onClose()} size="md">
      <Portal>
        <Drawer.Backdrop />
        <Drawer.Positioner>
          <Drawer.Content>
            <Drawer.Header>
              <Drawer.Title>Assistant</Drawer.Title>
              <Drawer.CloseTrigger asChild>
                <CloseButton size="sm" />
              </Drawer.CloseTrigger>
            </Drawer.Header>
            <Drawer.Body>
              <Stack gap="6">
                <Text fontSize="sm" color="fg.muted">
                  Give the assistant the documents this roadmap is based on, and it drafts the steps for you to review. Nothing changes until you apply a
                  proposal, and applying only changes the draft: you still publish it yourself.
                  {status?.model && ` Model: ${status.model}. ${status.runsToday} of ${status.maxRunsPerDay} runs used today.`}
                </Text>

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
                </Stack>

                <Stack gap="3">
                  <Field.Root>
                    <Field.Label>Anything to keep in mind (optional)</Field.Label>
                    <Textarea size="sm" rows={2} maxLength={2000} value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="For example: only the steps for international applicants" />
                  </Field.Root>
                  <Box>
                    <Button size="sm" onClick={() => void start()} loading={startState.loading} disabled={!sources.length || !!working}>
                      Draft from sources
                    </Button>
                  </Box>
                  {working && <Text fontSize="sm" color="fg.muted" aria-live="polite">Reading the sources and drafting… This can take a few minutes.</Text>}
                  {message && (
                    <Text fontSize="sm" color={message.tone === 'error' ? 'fg.error' : 'fg.muted'} role={message.tone === 'error' ? 'alert' : undefined}>
                      {message.text}
                    </Text>
                  )}
                </Stack>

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
      <Stack gap="3" as="ol" pl="5">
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
      <Text fontSize="xs" color="fg.muted">Applying replaces everything in the draft with this proposal. Your unsaved changes are saved first, and Discard draft still takes you back to the published version.</Text>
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


'use client'

import { Box, Button, Checkbox, Field, Flex, Heading, IconButton, Input, Menu, NativeSelect, Portal, RadioGroup, Separator, Stack, Text, Textarea } from '@chakra-ui/react'
import { resolveDeadline, termLabel, type CompileIssue, type ConnectorSpec, type Registry } from '@ecm/graph-core'
import { MarkdownEditor } from './MarkdownEditor'
import { NodeTypeSelect } from './NodeTypeSelect'
import { useTerm } from './RegistryContext'
import { SidePicker, type Side } from './SidePicker'
import { DeleteButton, GlueFields, LabelSidePicker, OrientationPicker, type GlueLead, type GlueStep } from './StageControls'
import { CONTAINER_TYPES, OVERLAY_TYPES, type FlowEdge, type FlowNode, type StageData, type StepData } from './convert'

type Props = {
  node: FlowNode | undefined
  /** The selected step cannot be reached from the route (it is not joined to the steps of the route by connectors). */
  offRoute: boolean
  edge: FlowEdge | undefined
  nodes: FlowNode[]
  edges: FlowEdge[]
  registry: Registry
  issues: CompileIssue[]
  onStep: (id: string, patch: Partial<StepData>) => void
  onContent: (id: string, patch: Partial<StepData['content']>) => void
  onStage: (id: string, patch: Partial<StageData>) => void
  onConnector: (id: string, key: string) => void
  onDelete: () => void
  /** Spreads the steps inside a group or sub-roadmap evenly. */
  onDistribute: (id: string) => void
  /** Where the route stands, and a way to start picking the start or the end on the canvas. */
  route: { hasStart: boolean; hasEnd: boolean; hasSteps: boolean; start?: { id: string; line: { side: 'top' | 'right' | 'bottom' | 'left'; length: number } }; end?: { id: string; line: { side: 'top' | 'right' | 'bottom' | 'left'; length: number } } }
  onPick: (kind: 'startLine' | 'endLine') => void
  /** Changes the side or length of the start or end line on a step. */
  onLine: (id: string, kind: 'startLine' | 'endLine', line: { side: 'top' | 'right' | 'bottom' | 'left'; length: number }) => void
  /** The start or end line selected by clicking it, if any, and a way to remove it. */
  pickedLine: { id: string; kind: 'startLine' | 'endLine'; line: { side: 'top' | 'right' | 'bottom' | 'left'; length: number } } | null
  onClearLine: () => void
  /** Chooses which side of a step a connector leaves from or arrives at. Doing so makes the choice the author's own. */
  onEdgeSide: (id: string, end: 'source' | 'target', side: 'top' | 'right' | 'bottom' | 'left') => void
  /** Hands a connector back to automatic routing. */
  onEdgeAuto: (id: string) => void
}

/**
 * A labelled text input with optional helper text under it.
 */
function TextField({ label, value, onChange, placeholder, hint }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: string }) {
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">{label}</Field.Label>
      <Input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {hint && <Field.HelperText fontSize="xs">{hint}</Field.HelperText>}
    </Field.Root>
  )
}

/** Formats a date as YYYY-MM-DD in local time. */
function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Today plus a number of days, as YYYY-MM-DD. */
function daysFromToday(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return isoDate(d)
}

/** The last day of the current month, as YYYY-MM-DD. */
function endOfMonth(): string {
  const d = new Date()
  return isoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

/** Formats a YYYY-MM-DD value as e.g. "Fri, 6 Nov 2026" for the summary line. */
function longDate(value: string): string {
  const d = new Date(`${value}T00:00:00`)
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * A date field: the browser's calendar picker plus one-click shortcuts and a clear button.
 */
function DateField({ label, value, onChange, shortcuts, hint }: { label: string; value: string; onChange: (v: string) => void; shortcuts: [string, () => string][]; hint?: string }) {
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">{label}</Field.Label>
      <Input type="date" value={value} onChange={(e) => onChange(e.target.value)} />
      <Flex gap="1.5" wrap="wrap">
        {shortcuts.map(([text, get]) => (
          <Button key={text} size="2xs" variant={value === get() ? 'solid' : 'outline'} onClick={() => onChange(get())}>
            {text}
          </Button>
        ))}
        {value && (
          <Button size="2xs" variant="ghost" color="fg.muted" onClick={() => onChange('')}>
            Clear
          </Button>
        )}
      </Flex>
      {value ? <Field.HelperText fontSize="xs">{longDate(value)}</Field.HelperText> : hint && <Field.HelperText fontSize="xs">{hint}</Field.HelperText>}
    </Field.Root>
  )
}

/** The deadline type of a step that has a date of its own and follows no kind of deadline. */
const OWN_DATE = 'custom'
/** The value of the "pick a date" choice in the deadline list. It is never saved. */
const PICK_DATE = '__date__'

/**
 * A step's deadline. Either a kind of deadline, whose date comes from the roadmap's term, or a date picked for this step alone.
 * Picking "A different date" swaps the list of kinds for a date picker, and a button there goes back to the list.
 */
function DeadlineField({ deadline, registry, onChange }: { deadline: { type: string; date?: string } | undefined; registry: Registry; onChange: (d: { type: string; date?: string } | undefined) => void }) {
  const { term, degreeLevel, termDates } = useTerm()
  // Only the kinds of deadline that the roadmap's degree level has rules for can be chosen.
  const types = Object.values(registry.deadlineTypes ?? {}).filter((t) => (degreeLevel && Object.keys(t.rules[degreeLevel] ?? {}).length > 0) || t.key === deadline?.type)
  // A step may carry a kind that is no longer in the registry. It stays selectable so that choosing something else is a deliberate act.
  const known = !deadline || types.some((t) => t.key === deadline.type)
  const resolved = resolveDeadline(deadline, termDates)

  if (deadline?.date) {
    return (
      <Stack gap="2">
        <DateField
          label="Deadline"
          value={deadline.date}
          shortcuts={[['Tomorrow', () => daysFromToday(1)], ['In 1 week', () => daysFromToday(7)], ['End of month', endOfMonth]]}
          // Clearing the date goes back to the list: to the kind the step had before, or to no deadline.
          onChange={(v) => onChange(v ? { type: deadline.type, date: v } : deadline.type === OWN_DATE ? undefined : { type: deadline.type })}
        />
        <Button size="xs" variant="outline" alignSelf="flex-start" onClick={() => onChange(deadline.type === OWN_DATE ? undefined : { type: deadline.type })}>
          Use a deadline from the term instead
        </Button>
      </Stack>
    )
  }

  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">Deadline</Field.Label>
      <NativeSelect.Root>
        <NativeSelect.Field
          value={deadline?.type ?? ''}
          onChange={(e) => {
            const v = e.target.value
            if (v === PICK_DATE) onChange({ type: OWN_DATE, date: resolved?.date ?? daysFromToday(7) })
            else onChange(v ? { type: v } : undefined)
          }}
        >
          <option value="">No deadline</option>
          {!known && deadline && <option value={deadline.type}>{deadline.type}</option>}
          {types.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name}
              {termDates[t.key] ? `: ${longDate(termDates[t.key]!)}` : ''}
            </option>
          ))}
          <option value={PICK_DATE}>A different date…</option>
        </NativeSelect.Field>
        <NativeSelect.Indicator />
      </NativeSelect.Root>
      {!deadline && types.length === 0 && (
        <Field.HelperText fontSize="xs">
          {degreeLevel ? `No deadlines are set up for ${registry.degreeLevels?.[degreeLevel]?.name ?? 'this degree level'} yet. Add them under Admin, Deadlines, or pick a date for this step.` : 'Choose a degree level under Term to see its deadlines, or pick a date for this step.'}
        </Field.HelperText>
      )}
      {deadline && (
        <Field.HelperText fontSize="xs">
          {resolved
            ? `Follows the roadmap's term${term ? ` (${termLabel(term)})` : ''}: ${longDate(resolved.date)}. Change it for the whole roadmap under Term.`
            : term
              ? `${termLabel(term)} has no date for this kind of deadline. Set one under Term, or pick a different date.`
              : 'The roadmap has no term yet. Set one under Term, or pick a different date.'}
        </Field.HelperText>
      )}
    </Field.Root>
  )
}

/**
 * One official link: the link text on top, the address underneath in a quieter style, in a single bordered card.
 */
function LinkRow({ link, onChange, onRemove }: { link: { label: string; url: string }; onChange: (patch: Partial<{ label: string; url: string }>) => void; onRemove: () => void }) {
  return (
    <Flex
      align="flex-start"
      gap="1"
      borderWidth="1px"
      borderColor="border"
      borderRadius="md"
      pl="3"
      pr="1"
      py="1"
      bg="white"
      _focusWithin={{ borderColor: 'border.inverted', boxShadow: '0 0 0 1px var(--chakra-colors-border-inverted)' }}
    >
      <Stack gap="0" flex="1" minW="0">
        <Input
          variant="subtle"
          bg="transparent"
          size="sm"
          px="0"
          h="7"
          fontWeight="medium"
          placeholder="Link text, e.g. Admissions page"
          aria-label="Link text"
          value={link.label}
          _focus={{ boxShadow: 'none', outline: 'none' }}
          onChange={(e) => onChange({ label: e.target.value })}
        />
        <Input
          variant="subtle"
          bg="transparent"
          size="xs"
          px="0"
          h="6"
          color="fg.muted"
          fontFamily="mono"
          placeholder="https://"
          aria-label="Link address"
          value={link.url}
          _focus={{ boxShadow: 'none', outline: 'none' }}
          onChange={(e) => onChange({ url: e.target.value })}
        />
      </Stack>
      <IconButton aria-label="Remove link" size="2xs" variant="ghost" color="fg.muted" onClick={onRemove}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </IconButton>
    </Flex>
  )
}

/**
 * A labelled select built on Chakra's native select.
 */
function SelectField({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">{label}</Field.Label>
      <NativeSelect.Root>
        <NativeSelect.Field value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map(([v, text]) => (
            <option key={v} value={v}>{text}</option>
          ))}
        </NativeSelect.Field>
        <NativeSelect.Indicator />
      </NativeSelect.Root>
    </Field.Root>
  )
}

/**
 * A short sample of a connector style: a line in its colour, thickness and dash pattern.
 */
function ConnectorSample({ spec }: { spec: ConnectorSpec }) {
  return (
    <svg width="56" height="12" viewBox="0 0 56 12" aria-hidden style={{ display: 'block', flexShrink: 0 }}>
      <line x1="3" y1="6" x2="53" y2="6" stroke={spec.color} strokeWidth={Math.min(Math.max(spec.width, 1), 6)} strokeDasharray={spec.dash ?? undefined} strokeLinecap="round" />
    </svg>
  )
}

/**
 * A custom dropdown for choosing a connector style, showing a sample of each style beside its name.
 */
function ConnectorStyleSelect({ value, onChange, connectors }: { value: string; onChange: (key: string) => void; connectors: ConnectorSpec[] }) {
  const current = connectors.find((c) => c.key === value) ?? connectors[0]
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">Style</Field.Label>
      <Menu.Root positioning={{ placement: 'bottom-start', sameWidth: true }} onSelect={(d) => onChange(d.value)}>
        <Menu.Trigger asChild>
          <Button variant="outline" w="full" justifyContent="space-between" fontWeight="normal">
            <Flex align="center" gap="3" minW="0">
              {current && <ConnectorSample spec={current} />}
              <Text truncate>{current?.name ?? value}</Text>
            </Flex>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden style={{ flexShrink: 0 }}><path d="M3.5 6 L8 10.5 L12.5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Button>
        </Menu.Trigger>
        <Portal>
          <Menu.Positioner>
            <Menu.Content>
              {connectors.map((c) => (
                <Menu.Item key={c.key} value={c.key} fontWeight={c.key === value ? 'semibold' : 'normal'}>
                  <ConnectorSample spec={c} />
                  <Text flex="1">{c.name}</Text>
                  {c.key === value && <Box as="span" aria-hidden>✓</Box>}
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Positioner>
        </Portal>
      </Menu.Root>
    </Field.Root>
  )
}

/**
 * Lists the problems the publish check would report for the current draft.
 */
function IssueList({ issues }: { issues: CompileIssue[] }) {
  if (issues.length === 0) {
    return <Text fontSize="sm" color="fg.muted">No problems found. This draft is ready to publish.</Text>
  }
  return (
    <Stack gap="2">
      {issues.map((i, n) => (
        <Flex key={n} gap="2" fontSize="sm" borderWidth="1px" borderColor="border.error" bg="bg.error" color="fg.error" borderRadius="md" p="3">
          <Box as="span" aria-hidden fontWeight="bold">!</Box>
          <Text>{i.message}{i.nodeId ? ` (${i.nodeId})` : ''}</Text>
        </Flex>
      ))}
    </Stack>
  )
}

/**
 * The right-hand panel: edits the selected step, stage or connector, or shows the publish check.
 */
/** The id of the shared block a placement stands for, if the node is one. */
function sharedBlockId(n: FlowNode): string | undefined {
  const raw = n.data.kind === 'step' ? (n.data as StepData).raw : undefined
  return (raw as { source?: string; blockId?: string } | undefined)?.source === 'block' ? (raw as { blockId: string }).blockId : undefined
}

export function Inspector({ node, offRoute, edge, nodes, edges, registry, issues, onStep, onContent, onStage, onConnector, onDelete, onDistribute, route, onPick, onLine, pickedLine, onClearLine, onEdgeSide, onEdgeAuto }: Props) {
  if (pickedLine && !node && !edge) {
    const { id, kind, line } = pickedLine
    const label = kind === 'startLine' ? 'Start' : 'End'
    return (
      <Stack gap="3.5" p="6">
        <Heading as="h2" fontSize="lg" fontWeight="semibold">{label} line</Heading>
        <Text fontSize="sm" color="fg.muted">Where the route {kind === 'startLine' ? 'begins' : 'finishes'}. Drag the circle at its end to change its length.</Text>
        {(() => {
          const n = nodes.find((x) => x.id === id)
          if (!n || n.data.kind !== 'step') return null
          return (
            <SidePicker label={kind === 'startLine' ? 'Attached to' : 'Leaves from'} step={{ ...n.data, id: n.id }} registry={registry} side={line.side} connector={registry.connectors['lead']} arrow={kind === 'startLine'} onChange={(v) => onLine(id, kind, { ...line, side: v })} />
          )
        })()}
        <Flex align="center" gap="2">
          <Text fontSize="sm" fontWeight="medium">Length</Text>
          <Button size="xs" variant="outline" aria-label="Shorter" disabled={line.length <= 20} onClick={() => onLine(id, kind, { ...line, length: Math.max(20, line.length - 10) })}>-</Button>
          <Text fontSize="sm" minW="10" textAlign="center">{line.length}</Text>
          <Button size="xs" variant="outline" aria-label="Longer" disabled={line.length >= 400} onClick={() => onLine(id, kind, { ...line, length: Math.min(400, line.length + 10) })}>+</Button>
        </Flex>
        <Separator />
        <DeleteButton label={`Remove the ${label.toLowerCase()} mark`} onClick={onClearLine} />
      </Stack>
    )
  }

  if (edge) {
    return (
      <Stack gap="3.5" p="6">
        <ConnectorStyleSelect
          value={edge.data?.connectorKey ?? 'route'}
          onChange={(v) => onConnector(edge.id, v)}
          connectors={Object.values(registry.connectors).filter((c) => c.key !== 'stage_divider')}
        />
        {([['source', 'Leaves from', edge.source, edge.sourceHandle], ['target', 'Arrives at', edge.target, edge.targetHandle]] as const).map(([end, label, id, side]) => {
          const n = nodes.find((x) => x.id === id)
          const spec = registry.connectors[edge.data?.connectorKey ?? 'route']
          if (!n || n.data.kind !== 'step') return null
          return (
            <SidePicker key={end} label={label} step={{ ...n.data, id: n.id }} registry={registry} side={(side ?? 'right') as Side} connector={spec} arrow={end === 'target'} onChange={(v) => onEdgeSide(edge.id, end, v)} />
          )
        })}
        <Text fontSize="xs" color="fg.muted">Drag any part of the line to move it sideways, or drag an end to a different step. Choosing a side here keeps it that way.</Text>
        <Button size="sm" variant="subtle" alignSelf="flex-start" onClick={() => onEdgeAuto(edge.id)}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Reset to automatic routing
        </Button>
        <Separator />
        <DeleteButton label="Delete connector" onClick={onDelete} />
      </Stack>
    )
  }

  const shared = node?.data.kind === 'step' ? (node.data.raw as { source?: string; blockId?: string } | undefined) : undefined
  if (node && shared?.source === 'block') {
    return (
      <Stack gap="3.5" p="6">
        <Heading as="h2" fontSize="lg" fontWeight="semibold">{(node.data as StepData).content.title}</Heading>
        <Text fontSize="sm" color="fg.muted">A shared block. Its steps are the same in every roadmap that places it, so they are changed in the block itself, and a roadmap always shows the newest published version.</Text>
        <Button asChild size="sm" variant="outline">
          <a href={`/admin/blocks/${shared.blockId}`} target="_blank" rel="noreferrer">Edit shared block</a>
        </Button>
        <Text fontSize="sm" color="fg.muted">Connect it to the steps before and after it. The route enters at the block&apos;s entry step and leaves from its exit step.</Text>
        <Separator />
        <DeleteButton label="Remove from this roadmap" onClick={onDelete} />
      </Stack>
    )
  }

  if (node?.data.kind === 'step' && node.data.shared) {
    const d = node.data as StepData
    const group = nodes.find((n) => n.id === d.shared)
    return (
      <Stack gap="3.5" p="6">
        <Heading as="h2" fontSize="lg" fontWeight="semibold">{d.content.title}</Heading>
        <Text fontSize="sm" color="fg.muted">
          A step of the shared block {group ? `“${(group.data as StepData).content.title}”` : ''}. Its words, type and connectors come from the block and are the same in every roadmap. Its size is the block&apos;s, and where it sits comes from this roadmap&apos;s spacing preset (Compact, Balanced or Comfortable, in the toolbar at the bottom), so it is laid out again whenever the block or the preset changes.
        </Text>
        {group && sharedBlockId(group) && (
          <Button asChild size="sm" variant="outline">
            <a href={`/admin/blocks/${sharedBlockId(group)}`} target="_blank" rel="noreferrer">Edit shared block</a>
          </Button>
        )}
      </Stack>
    )
  }

  if (node?.data.kind === 'stage') {
    const d = node.data as StageData
    return (
      <Stack gap="3.5" p="6">
        <TextField label="Label" value={d.label} onChange={(v) => onStage(node.id, { label: v })} />
        <OrientationPicker label={d.label} value={d.orientation ?? 'vertical'} onChange={(v) => onStage(node.id, { orientation: v })} />
        <LabelSidePicker orientation={d.orientation ?? 'vertical'} label={d.label} value={d.labelSide} onChange={(v) => onStage(node.id, { labelSide: v })} />
        <Flex align="center" gap="2">
          <Text fontSize="sm" fontWeight="medium">Length</Text>
          <Button size="xs" variant="outline" aria-label="Shorter" disabled={d.h <= 20} onClick={() => onStage(node.id, { h: Math.max(20, d.h - 10) })}>-</Button>
          <Text fontSize="sm" minW="10" textAlign="center">{Math.round(d.h)}</Text>
          <Button size="xs" variant="outline" aria-label="Longer" disabled={d.h >= 1000} onClick={() => onStage(node.id, { h: Math.min(1000, d.h + 10) })}>+</Button>
        </Flex>
        <GlueFields
          key={node.id}
          value={d.connectorId ?? ''}
          onChange={(v) => onStage(node.id, { connectorId: v, at: v ? 0.5 : undefined })}
          edges={edges.map((e) => ({ id: e.id, source: e.source, target: e.target }))}
          steps={nodes.flatMap((n): GlueStep[] => (n.data.kind === 'step' && !CONTAINER_TYPES.includes(n.data.typeKey) ? [{ id: n.id, title: n.data.content.title || n.id, spec: registry.nodes[n.data.typeKey] }] : []))}
          leads={nodes.flatMap((n): GlueLead[] => {
            if (n.data.kind !== 'step') return []
            const name = n.data.content.title || n.id
            return [
              ...(n.data.startLine ? [{ value: `lead:start:${n.id}`, name: `Start line (${name})` }] : []),
              ...(n.data.endLine ? [{ value: `lead:end:${n.id}`, name: `End line (${name})` }] : []),
            ]
          })}
        />
        <Text fontSize="xs" color="fg.muted">A glued stage sits on its connector or start or end line, slides along it when dragged and follows it when steps move. Drop a stage near a connector to glue it.</Text>
        <Separator />
        <DeleteButton label="Delete stage" onClick={onDelete} />
      </Stack>
    )
  }

  if (node?.data.kind === 'step') {
    const d = node.data as StepData
    const c = d.content
    const isContainer = CONTAINER_TYPES.includes(d.typeKey)
    return (
      <Stack gap="3.5" p="6">
        {offRoute && (
          <Box borderWidth="1px" borderColor={d.anytime ? 'border' : 'border.error'} bg={d.anytime ? undefined : 'bg.error'} borderRadius="md" p="3">
            <SelectField
              label="This step is not connected to the route"
              value={d.anytime ? 'anytime' : 'connect'}
              onChange={(v) => onStep(node.id, { anytime: v === 'anytime' })}
              options={[['connect', 'It needs to be connected to the route'], ['anytime', 'It does not need the route (can be done any time)']]}
            />
            <Text fontSize="xs" color="fg.muted" mt="1.5">
              {d.anytime ? 'This step is shown on the map without a route to it.' : 'Connect it to a step on the route, or choose that it does not need the route. Until then it is not published.'}
            </Text>
          </Box>
        )}
        <NodeTypeSelect
          label="Type"
          value={d.typeKey}
          onChange={(v) => onStep(node.id, { typeKey: v })}
          specs={Object.values(registry.nodes).filter((s) => !OVERLAY_TYPES.includes(s.key) || s.key === d.typeKey)}
        />
        <TextField
          label={d.typeKey === 'group_box' ? 'Title (optional)' : 'Title'}
          placeholder={d.typeKey === 'group_box' ? 'Not shown on the map' : 'Short name for this step'}
          value={c.title}
          onChange={(v) => onContent(node.id, { title: v })}
        />
        <Checkbox.Root checked={isContainer ? d.autoFit !== false : !!d.autoFit} onCheckedChange={(e) => onStep(node.id, { autoFit: !!e.checked })}>
          <Checkbox.HiddenInput />
          <Checkbox.Control />
          <Checkbox.Label fontSize="sm">{isContainer ? 'Fit to the steps inside' : 'Fit width to the title (no wrapping)'}</Checkbox.Label>
        </Checkbox.Root>
        {isContainer && (
          <Box>
            <Button size="sm" variant="outline" onClick={() => onDistribute(node.id)} disabled={nodes.filter((n) => n.parentId === node.id && n.data.kind === 'step').length < 2}>
              Distribute content evenly
            </Button>
            <Text fontSize="xs" color="fg.muted" mt="1.5">Keeps the order of the steps inside and puts the same space between each.</Text>
          </Box>
        )}
        {!isContainer && <Text fontSize="xs" color="fg.muted" mt="-2">Resizing the shape by hand turns this off, and the title wraps.</Text>}
        {!isContainer && (
          <>
            <MarkdownEditor
              key={node.id}
              label="Details shown when the step is clicked"
              hint="If left empty, readers see that there is nothing to display."
              value={c.why}
              onChange={(v) => onContent(node.id, { why: v })}
            />
            <RadioGroup.Root value={c.requirement} onValueChange={(e) => onContent(node.id, e.value === 'required' ? { requirement: 'required', conditionText: undefined } : { requirement: 'some' })}>
              <Text fontSize="sm" fontWeight="semibold" mb="2">Who needs this step?</Text>
              <Stack gap="2">
                {([['required', 'Everyone'], ['some', 'Some applicants']] as const).map(([v, text]) => (
                  <RadioGroup.Item key={v} value={v}>
                    <RadioGroup.ItemHiddenInput />
                    <RadioGroup.ItemIndicator />
                    <RadioGroup.ItemText>{text}</RadioGroup.ItemText>
                  </RadioGroup.Item>
                ))}
              </Stack>
            </RadioGroup.Root>
            {(c.requirement === 'some' || c.conditionText) && (
              <TextField
                label="Condition text"
                value={c.conditionText ?? ''}
                placeholder="Who is this for?"
                hint="Shown as a pill on the step, so readers see who needs it."
                onChange={(v) => onContent(node.id, { conditionText: v || undefined })}
              />
            )}
            <DeadlineField deadline={c.deadline} registry={registry} onChange={(deadline) => onContent(node.id, { deadline })} />
            <Flex gap="2" align="flex-end">
              <Field.Root flex="1">
                <Field.Label fontSize="sm" fontWeight="medium">Last checked</Field.Label>
                <Input type="date" value={c.checkedOn ?? ''} onChange={(e) => onContent(node.id, { checkedOn: e.target.value || undefined })} />
              </Field.Root>
              <Button variant="outline" onClick={() => onContent(node.id, { checkedOn: daysFromToday(0) })}>Checked today</Button>
            </Flex>
            <Box>
              <Text fontSize="sm" fontWeight="medium">Official links</Text>
              <Text fontSize="xs" color="fg.muted" mb="2">Pages students should visit for this step.</Text>
              <Stack gap="2">
                {c.links.map((l, i) => (
                  <LinkRow
                    key={i}
                    link={l}
                    onChange={(patch) => onContent(node.id, { links: c.links.map((x, j) => (j === i ? { ...x, ...patch } : x)) })}
                    onRemove={() => onContent(node.id, { links: c.links.filter((_, j) => j !== i) })}
                  />
                ))}
                <Button size="xs" variant="outline" alignSelf="flex-start" onClick={() => onContent(node.id, { links: [...c.links, { label: '', url: '' }] })}>
                  + Add link
                </Button>
              </Stack>
            </Box>
          </>
        )}
        <Flex gap="3">
          <Field.Root>
            <Field.Label fontSize="sm" fontWeight="medium">Width</Field.Label>
            <Input type="number" value={d.w} onChange={(e) => onStep(node.id, { w: Math.max(40, Number(e.target.value) || 40) })} />
          </Field.Root>
          <Field.Root>
            <Field.Label fontSize="sm" fontWeight="medium">Height</Field.Label>
            <Input type="number" value={d.h} onChange={(e) => onStep(node.id, { h: Math.max(24, Number(e.target.value) || 24) })} />
          </Field.Root>
        </Flex>
        <Separator />
        <DeleteButton label="Delete step" onClick={onDelete} />
      </Stack>
    )
  }

  return (
    <Stack gap="3.5" p="6">
      <Heading as="h2" fontSize="lg" fontWeight="semibold">Publish check</Heading>
      <IssueList issues={issues} />
      <Text fontSize="sm" color="fg.muted">
        Select a step, a stage or a connector to edit it. Drag from a dot on a step to another step to connect them.
      </Text>
      {route.hasSteps && (
        <Box borderWidth="1px" borderColor="border.muted" borderRadius="md" p="3">
          <Text fontSize="sm" fontWeight="semibold" mb="2">Start and end of the route</Text>
          <Stack gap="2">
            {([['startLine', 'Start', route.start], ['endLine', 'End', route.end]] as const).map(([kind, label, mark]) => (
              <Stack key={kind} gap="1.5">
                <Flex align="center" justify="space-between" gap="2">
                  <Text fontSize="sm" color={mark ? 'fg' : 'fg.muted'}>{label}: {mark ? 'marked' : 'not marked yet'}</Text>
                  <Button size="xs" variant="outline" onClick={() => onPick(kind)}>{mark ? 'Pick another' : 'Pick a step'}</Button>
                </Flex>
                {mark && (
                  <Flex align="center" gap="2">
                    <Text fontSize="xs" color="fg.muted">Leaves from</Text>
                    <NativeSelect.Root size="xs" w="auto">
                      <NativeSelect.Field value={mark.line.side} onChange={(e) => onLine(mark.id, kind, { ...mark.line, side: e.target.value as typeof mark.line.side })}>
                        {([['top', 'Top'], ['right', 'Right'], ['bottom', 'Bottom'], ['left', 'Left']] as const).map(([v, text]) => <option key={v} value={v}>{text}</option>)}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                  </Flex>
                )}
              </Stack>
            ))}
          </Stack>
          <Text fontSize="xs" color="fg.muted" mt="2">Drag the circle at the end of a line to change its length. You will be asked when you publish if they are not marked.</Text>
        </Box>
      )}
      <Text fontSize="sm" color="fg.muted">
        Steps not connected to the route are flagged "Not on the route".
      </Text>
    </Stack>
  )
}

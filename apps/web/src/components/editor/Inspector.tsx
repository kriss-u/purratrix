'use client'

import { Badge, Box, Button, Checkbox, Field, Flex, Heading, IconButton, Input, Menu, NativeSelect, Portal, RadioGroup, Separator, Stack, Text, Textarea } from '@chakra-ui/react'
import { renderNode, type CompileIssue, type CompiledNode, type ConnectorSpec, type Registry } from '@ecm/graph-core'
import { useState } from 'react'
import { CONTAINER_TYPES, OVERLAY_TYPES, type FlowEdge, type FlowNode, type StageData, type StepData } from './convert'

type Props = {
  node: FlowNode | undefined
  edge: FlowEdge | undefined
  nodes: FlowNode[]
  edges: FlowEdge[]
  registry: Registry
  issues: CompileIssue[]
  onStep: (id: string, patch: Partial<StepData>) => void
  onContent: (id: string, patch: Partial<StepData['content']>) => void
  onStage: (id: string, patch: Partial<StageData>) => void
  onParent: (id: string, parentId: string | null) => void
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

type Side = 'top' | 'right' | 'bottom' | 'left'
const SIDES: Side[] = ['top', 'right', 'bottom', 'left']

/**
 * An isolated view of one step, drawn the way the editor draws it, with a dot on each side. Clicking a dot chooses
 * where the connector leaves or arrives, and a short stub in the connector's own style shows the choice.
 */
function SidePicker({ label, node, registry, side, connector, arrow, onChange }: {
  label: string
  node: FlowNode
  registry: Registry
  side: Side
  connector?: ConnectorSpec
  arrow?: boolean
  onChange: (side: Side) => void
}) {
  const [hover, setHover] = useState<Side | null>(null)
  if (node.data.kind !== 'step') return null
  const d = node.data
  const PAD = 30
  const MAX_W = 240
  const MAX_H = 84
  const scale = Math.min(1, MAX_W / d.w, MAX_H / d.h)
  const w = d.w * scale
  const h = d.h * scale
  const compiled: CompiledNode = {
    id: node.id, typeKey: d.typeKey, x: 0, y: 0, w: d.w, h: d.h,
    title: d.content.title, why: d.content.why, links: d.content.links, requirement: d.content.requirement,
    conditionText: undefined, titlePos: d.titlePos,
  }
  const markup = renderNode(compiled, registry.nodes[d.typeKey]).replace(' tabindex="0"', '').replace('role="button"', 'role="img"')
  const pt: Record<Side, [number, number]> = {
    top: [PAD + w / 2, PAD], right: [PAD + w, PAD + h / 2], bottom: [PAD + w / 2, PAD + h], left: [PAD, PAD + h / 2],
  }
  const out: Record<Side, [number, number]> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] }
  const [sx, sy] = pt[side]
  const [ox, oy] = out[side]
  const STUB = 22
  const stubEnd: [number, number] = arrow ? [sx + ox * 3, sy + oy * 3] : [sx + ox * STUB, sy + oy * STUB]
  const stubStart: [number, number] = arrow ? [sx + ox * STUB, sy + oy * STUB] : [sx, sy]
  const color = connector?.color ?? '#2563EB'
  return (
    <Stack gap="1.5">
      <Text fontSize="sm" fontWeight="medium">{label}</Text>
      <Box borderWidth="1px" borderRadius="md" bg="bg.subtle" display="flex" justifyContent="center" py="1">
        <svg width={w + PAD * 2} height={h + PAD * 2} viewBox={`0 0 ${w + PAD * 2} ${h + PAD * 2}`} role="group" aria-label={label} style={{ display: 'block', maxWidth: '100%' }}>
          <g transform={`translate(${PAD} ${PAD}) scale(${scale})`} style={{ pointerEvents: 'none' }} dangerouslySetInnerHTML={{ __html: markup }} />
          <defs>
            <marker id={`pick-arrow-${node.id}-${label}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill={color} />
            </marker>
          </defs>
          <line x1={stubStart[0]} y1={stubStart[1]} x2={stubEnd[0]} y2={stubEnd[1]} stroke={color} strokeWidth={connector ? Math.min(Math.max(connector.width, 1.5), 4) : 2} strokeDasharray={connector?.dash ?? undefined} strokeLinecap="round" markerEnd={arrow ? `url(#pick-arrow-${node.id}-${label})` : undefined} />
          {SIDES.map((sd) => {
            const [cx, cy] = pt[sd]
            const on = sd === side
            return (
              <g key={sd} role="button" tabIndex={0} aria-label={`${label}: ${sd}`} aria-pressed={on} style={{ cursor: 'pointer', outline: 'none' }}
                onClick={() => onChange(sd)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChange(sd) } }}
                onMouseEnter={() => setHover(sd)} onMouseLeave={() => setHover(null)}>
                <circle cx={cx} cy={cy} r={12} fill="transparent" />
                <circle cx={cx} cy={cy} r={on ? 6 : hover === sd ? 5.5 : 4.5} fill={on ? '#2563EB' : '#fff'} stroke={on || hover === sd ? '#2563EB' : '#71717a'} strokeWidth={2} />
              </g>
            )
          })}
        </svg>
      </Box>
    </Stack>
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
export function Inspector({ node, edge, nodes, edges, registry, issues, onStep, onContent, onStage, onParent, onConnector, onDelete, onDistribute, route, onPick, onLine, pickedLine, onClearLine, onEdgeSide, onEdgeAuto }: Props) {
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
            <SidePicker label={kind === 'startLine' ? 'Attached to' : 'Leaves from'} node={n} registry={registry} side={line.side} connector={registry.connectors['lead']} arrow={kind === 'startLine'} onChange={(v) => onLine(id, kind, { ...line, side: v })} />
          )
        })()}
        <Flex align="center" gap="2">
          <Text fontSize="sm" fontWeight="medium">Length</Text>
          <Button size="xs" variant="outline" aria-label="Shorter" disabled={line.length <= 20} onClick={() => onLine(id, kind, { ...line, length: Math.max(20, line.length - 10) })}>-</Button>
          <Text fontSize="sm" minW="10" textAlign="center">{line.length}</Text>
          <Button size="xs" variant="outline" aria-label="Longer" disabled={line.length >= 400} onClick={() => onLine(id, kind, { ...line, length: Math.min(400, line.length + 10) })}>+</Button>
        </Flex>
        <Separator />
        <Button size="sm" variant="ghost" colorPalette="red" alignSelf="flex-start" onClick={onClearLine}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8h5.8l.6-8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Remove the {label.toLowerCase()} mark
        </Button>
      </Stack>
    )
  }

  if (edge) {
    return (
      <Stack gap="3.5" p="6">
        <Heading as="h2" fontSize="lg" fontWeight="semibold">Connector</Heading>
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
            <SidePicker key={end} label={label} node={n} registry={registry} side={(side ?? 'right') as Side} connector={spec} arrow={end === 'target'} onChange={(v) => onEdgeSide(edge.id, end, v)} />
          )
        })}
        <Text fontSize="xs" color="fg.muted">Drag any part of the line to move it sideways, or drag an end to a different step. Choosing a side here keeps it that way.</Text>
        <Button size="sm" variant="subtle" alignSelf="flex-start" onClick={() => onEdgeAuto(edge.id)}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Reset to automatic routing
        </Button>
        <Separator />
        <Button size="sm" variant="ghost" colorPalette="red" alignSelf="flex-start" onClick={onDelete}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8h5.8l.6-8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Delete connector
        </Button>
      </Stack>
    )
  }

  if (node?.data.kind === 'stage') {
    const d = node.data as StageData
    return (
      <Stack gap="3.5" p="6">
        <Heading as="h2" fontSize="lg" fontWeight="semibold">Stage divider</Heading>
        <TextField label="Label" value={d.label} onChange={(v) => onStage(node.id, { label: v })} />
        <SelectField
          label="Orientation"
          value={d.orientation ?? 'vertical'}
          onChange={(v) => onStage(node.id, { orientation: v as 'vertical' | 'horizontal' })}
          options={[['vertical', 'Vertical'], ['horizontal', 'Horizontal']]}
        />
        <SelectField
          label="Label position"
          value={d.labelSide ?? ''}
          onChange={(v) => onStage(node.id, { labelSide: (v || undefined) as StageData['labelSide'] })}
          options={[['', `Automatic (${(d.orientation ?? 'vertical') === 'vertical' ? 'bottom' : 'left'})`], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']]}
        />
        <SelectField
          label="Glued to connector"
          value={d.connectorId ?? ''}
          onChange={(v) => onStage(node.id, { connectorId: v || undefined, at: v ? 0.5 : undefined })}
          options={[
            ['', 'None (free)'],
            ...edges.map((e): [string, string] => {
              const title = (id: string) => (nodes.find((n) => n.id === id)?.data as StepData | undefined)?.content?.title || id
              return [e.id, `${title(e.source)} to ${title(e.target)}`]
            }),
            // The start and end lines can have a stage glued to them as well.
            ...nodes.flatMap((n): [string, string][] => {
              if (n.data.kind !== 'step') return []
              const s = n.data as StepData
              const name = s.content.title || n.id
              return [...(s.startLine ? [[`lead:start:${n.id}`, `Start line (${name})`] as [string, string]] : []), ...(s.endLine ? [[`lead:end:${n.id}`, `End line (${name})`] as [string, string]] : [])]
            }),
          ]}
        />
        <Text fontSize="xs" color="fg.muted">A glued stage sits on its connector or start or end line, slides along it when dragged and follows it when steps move. Drop a stage near a connector to glue it.</Text>
        <Button variant="outline" onClick={onDelete}>Delete stage</Button>
      </Stack>
    )
  }

  if (node?.data.kind === 'step') {
    const d = node.data as StepData
    const c = d.content
    const containers = nodes.filter((n) => n.data.kind === 'step' && CONTAINER_TYPES.includes((n.data as StepData).typeKey) && n.id !== node.id)
    const isContainer = CONTAINER_TYPES.includes(d.typeKey)
    return (
      <Stack gap="3.5" p="6">
        <Flex align="center" justify="space-between">
          <Heading as="h2" fontSize="lg" fontWeight="semibold">Step</Heading>
          {!isContainer && <Badge variant="outline" colorPalette="gray">{c.requirement === 'required' ? 'Required' : 'Optional'}</Badge>}
        </Flex>
        <SelectField
          label="Type"
          value={d.typeKey}
          onChange={(v) => onStep(node.id, { typeKey: v })}
          options={Object.values(registry.nodes).filter((s) => !OVERLAY_TYPES.includes(s.key) || s.key === d.typeKey).map((s) => [s.key, s.name])}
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
            <Field.Root>
              <Field.Label fontSize="sm" fontWeight="medium">What this step is</Field.Label>
              <Textarea rows={4} value={c.why} onChange={(e) => onContent(node.id, { why: e.target.value })} />
            </Field.Root>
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
                label="Condition text (typed by you)"
                value={c.conditionText ?? ''}
                placeholder="Who is this for?"
                hint="Shown as a pill on the step, so readers see who needs it."
                onChange={(v) => onContent(node.id, { conditionText: v || undefined })}
              />
            )}
            <DateField
              label="Deadline"
              value={c.deadline?.date ?? ''}
              hint="Pick a date, or leave empty if there is no deadline."
              shortcuts={[['Tomorrow', () => daysFromToday(1)], ['In 1 week', () => daysFromToday(7)], ['End of month', endOfMonth]]}
              onChange={(v) => onContent(node.id, { deadline: v ? { date: v, type: c.deadline?.type ?? 'priority' } : undefined })}
            />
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
            <Checkbox.Root checked={d.anytime} onCheckedChange={(e) => onStep(node.id, { anytime: !!e.checked })}>
              <Checkbox.HiddenInput />
              <Checkbox.Control />
              <Checkbox.Label fontSize="sm">Do any time, not on the route</Checkbox.Label>
            </Checkbox.Root>
            <SelectField
              label="Inside group"
              value={node.parentId ?? ''}
              onChange={(v) => onParent(node.id, v || null)}
              options={[['', 'None'], ...containers.map((n): [string, string] => [n.id, (n.data as StepData).content.title || n.id])]}
            />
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
        <Button variant="outline" onClick={onDelete}>Delete step</Button>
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

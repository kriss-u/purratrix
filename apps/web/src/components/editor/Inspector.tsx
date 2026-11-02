'use client'

import { Box, Button, Checkbox, Field, Flex, Heading, Input, NativeSelect, Stack, Text, Textarea } from '@chakra-ui/react'
import type { CompileIssue, Registry } from '@ecm/graph-core'
import { CONTAINER_TYPES, type FlowEdge, type FlowNode, type StageData, type StepData } from './convert'

type Props = {
  node: FlowNode | undefined
  edge: FlowEdge | undefined
  nodes: FlowNode[]
  registry: Registry
  issues: CompileIssue[]
  onStep: (id: string, patch: Partial<StepData>) => void
  onContent: (id: string, patch: Partial<StepData['content']>) => void
  onStage: (id: string, label: string) => void
  onParent: (id: string, parentId: string | null) => void
  onConnector: (id: string, key: string) => void
  onDelete: () => void
}

/**
 * A labelled text input used by the inspector fields.
 */
function TextField({ label, value, onChange, type = 'text', placeholder }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string }) {
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">{label}</Field.Label>
      <Input size="sm" type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} borderColor="gray.400" />
    </Field.Root>
  )
}

/**
 * A labelled select built on Chakra's native select.
 */
function SelectField({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">{label}</Field.Label>
      <NativeSelect.Root size="sm">
        <NativeSelect.Field value={value} onChange={(e) => onChange(e.target.value)} borderColor="gray.400">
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
 * Lists the problems the publish check would report for the current draft.
 */
function IssueList({ issues }: { issues: CompileIssue[] }) {
  if (issues.length === 0) {
    return <Text fontSize="sm" color="gray.700">No problems found. This draft is ready to publish.</Text>
  }
  return (
    <Stack gap="2">
      {issues.map((i, n) => (
        <Flex key={n} gap="2" fontSize="sm" borderWidth="1px" borderColor="red.600" bg="red.50" color="red.900" borderRadius="md" p="2">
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
export function Inspector({ node, edge, nodes, registry, issues, onStep, onContent, onStage, onParent, onConnector, onDelete }: Props) {
  if (edge) {
    return (
      <Stack gap="4" p="4">
        <Heading as="h2" fontSize="md">Connector</Heading>
        <SelectField
          label="Style"
          value={edge.data?.connectorKey ?? 'route'}
          onChange={(v) => onConnector(edge.id, v)}
          options={Object.values(registry.connectors).filter((c) => c.key !== 'stage_divider').map((c) => [c.key, c.name])}
        />
        <Button size="sm" variant="outline" onClick={onDelete}>Delete connector</Button>
      </Stack>
    )
  }

  if (node?.data.kind === 'stage') {
    const d = node.data as StageData
    return (
      <Stack gap="4" p="4">
        <Heading as="h2" fontSize="md">Stage divider</Heading>
        <TextField label="Label" value={d.label} onChange={(v) => onStage(node.id, v)} />
        <Button size="sm" variant="outline" onClick={onDelete}>Delete stage</Button>
      </Stack>
    )
  }

  if (node?.data.kind === 'step') {
    const d = node.data as StepData
    const c = d.content
    const containers = nodes.filter((n) => n.data.kind === 'step' && CONTAINER_TYPES.includes((n.data as StepData).typeKey) && n.id !== node.id)
    const isContainer = CONTAINER_TYPES.includes(d.typeKey)
    return (
      <Stack gap="4" p="4" overflowY="auto">
        <Heading as="h2" fontSize="md">Step</Heading>
        <SelectField
          label="Type"
          value={d.typeKey}
          onChange={(v) => onStep(node.id, { typeKey: v })}
          options={Object.values(registry.nodes).map((s) => [s.key, s.name])}
        />
        <TextField label="Title" value={c.title} onChange={(v) => onContent(node.id, { title: v })} />
        {!isContainer && (
          <>
            <Field.Root>
              <Field.Label fontSize="sm" fontWeight="medium">Why it matters</Field.Label>
              <Textarea size="sm" rows={4} value={c.why} onChange={(e) => onContent(node.id, { why: e.target.value })} borderColor="gray.400" />
            </Field.Root>
            <SelectField
              label="Who needs it"
              value={c.requirement}
              onChange={(v) => onContent(node.id, { requirement: v as 'required' | 'some' })}
              options={[['required', 'Everyone'], ['some', 'Some applicants only']]}
            />
            <TextField label="Condition text" value={c.conditionText ?? ''} placeholder="If GPA under 3.5" onChange={(v) => onContent(node.id, { conditionText: v || undefined })} />
            <TextField
              label="Deadline"
              type="date"
              value={c.deadline?.date ?? ''}
              onChange={(v) => onContent(node.id, { deadline: v ? { date: v, type: c.deadline?.type ?? 'priority' } : undefined })}
            />
            <TextField label="Date last checked" type="date" value={c.checkedOn ?? ''} onChange={(v) => onContent(node.id, { checkedOn: v || undefined })} />
            <Box>
              <Text fontSize="sm" fontWeight="medium" mb="2">Official links</Text>
              <Stack gap="3">
                {c.links.map((l, i) => (
                  <Stack key={i} gap="1" borderWidth="1px" borderColor="gray.200" borderRadius="md" p="2">
                    <Input size="sm" placeholder="Label" value={l.label} borderColor="gray.400" onChange={(e) => onContent(node.id, { links: c.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                    <Input size="sm" placeholder="https://" value={l.url} borderColor="gray.400" onChange={(e) => onContent(node.id, { links: c.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} />
                    <Button size="xs" variant="ghost" alignSelf="flex-start" onClick={() => onContent(node.id, { links: c.links.filter((_, j) => j !== i) })}>Remove link</Button>
                  </Stack>
                ))}
                <Button size="xs" variant="outline" alignSelf="flex-start" onClick={() => onContent(node.id, { links: [...c.links, { label: '', url: '' }] })}>Add link</Button>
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
            <Input size="sm" type="number" value={d.w} borderColor="gray.400" onChange={(e) => onStep(node.id, { w: Math.max(40, Number(e.target.value) || 40) })} />
          </Field.Root>
          <Field.Root>
            <Field.Label fontSize="sm" fontWeight="medium">Height</Field.Label>
            <Input size="sm" type="number" value={d.h} borderColor="gray.400" onChange={(e) => onStep(node.id, { h: Math.max(24, Number(e.target.value) || 24) })} />
          </Field.Root>
        </Flex>
        <Button size="sm" variant="outline" onClick={onDelete}>Delete step</Button>
      </Stack>
    )
  }

  return (
    <Stack gap="4" p="4">
      <Heading as="h2" fontSize="md">Publish check</Heading>
      <IssueList issues={issues} />
      <Text fontSize="sm" color="gray.600">
        Select a step, a stage or a connector to edit it. Drag from a dot on a step to another step to connect them.
      </Text>
    </Stack>
  )
}

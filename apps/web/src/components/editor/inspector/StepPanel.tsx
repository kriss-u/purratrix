import { Box, Button, Checkbox, Field, Flex, Input, Separator, Stack, Text } from '@chakra-ui/react'
import type { Registry } from '@purratrix/graph-core'
import { MarkdownEditor } from '../MarkdownEditor'
import { NodeTypeSelect } from '../NodeTypeSelect'
import { DeleteButton } from '../StageControls'
import { CONTAINER_TYPES, OVERLAY_TYPES, type FlowNode, type StepData } from '../flow'
import { AudienceField } from './AudienceField'
import { DeadlineField } from './DeadlineField'
import { daysFromToday } from './dates'
import { LinksField } from './LinksField'
import { TextField } from './TextField'

type Props = {
  node: FlowNode
  nodes: FlowNode[]
  registry: Registry
  offRoute: boolean
  onStep: (id: string, patch: Partial<StepData>) => void
  onContent: (id: string, patch: Partial<StepData['content']>) => void
  onDistribute: (id: string) => void
  onUngroup: (id: string) => void
  onDelete: () => void
}

/** Warns that a step is not joined to the route, and lets the author say it does not need to be. */
function OffRouteNotice({ d, onChange }: { d: StepData; onChange: (anytime: boolean) => void }) {
  return (
    <Box borderWidth="1px" borderColor={d.anytime ? 'border' : 'border.error'} bg={d.anytime ? undefined : 'bg.error'} borderRadius="md" p="3">
      <Text fontSize="sm" fontWeight="semibold" color={d.anytime ? 'fg' : 'fg.error'}>
        {d.anytime ? 'Stands alone: no route needed' : 'Not connected to the route'}
      </Text>
      {!d.anytime && (
        <Text fontSize="xs" color="fg.muted" mt="1">
          Connect it to a step, or confirm it is meant to stand alone. Otherwise the roadmap is flagged for review.
        </Text>
      )}
      <Checkbox.Root mt="2.5" checked={!!d.anytime} onCheckedChange={(e) => onChange(!!e.checked)}>
        <Checkbox.HiddenInput />
        <Checkbox.Control />
        <Checkbox.Label fontSize="sm" fontWeight="normal">Yes, this is meant to stand alone</Checkbox.Label>
      </Checkbox.Root>
    </Box>
  )
}

/** The fields only a plain step has (not a group): details, who it is for, deadline, last checked and links. */
function StepContentFields({ node, nodes, d, registry, onContent }: { node: FlowNode; nodes: FlowNode[]; d: StepData; registry: Registry; onContent: Props['onContent'] }) {
  const c = d.content
  return (
    <>
      <MarkdownEditor
        key={node.id}
        label="Details shown when the step is clicked"
        hint="If left empty, readers see that there is nothing to display."
        value={c.details}
        onChange={(v) => onContent(node.id, { details: v })}
      />
      <AudienceField condition={c.condition} onChange={(condition) => onContent(node.id, { condition })} />
      <TextField
        label="Other condition (optional)"
        value={c.conditionText ?? ''}
        placeholder="For example: If you have AP credit"
        hint="Shown as a pill on the step, after who it is for. Use it for what the choices above cannot say."
        onChange={(v) => onContent(node.id, { conditionText: v || undefined })}
      />
      <DeadlineField
        deadline={c.deadline}
        due={c.due}
        // A relative deadline counts from a step on the route (not a task inside a group, and not this step itself).
        steps={nodes.filter((n) => n.id !== node.id && !n.parentId && !CONTAINER_TYPES.includes((n.data as StepData).typeKey) && !OVERLAY_TYPES.includes((n.data as StepData).typeKey) && (n.data as StepData).content?.title).map((n) => ({ id: n.id, title: (n.data as StepData).content.title }))}
        registry={registry}
        onChange={(patch) => onContent(node.id, patch)}
      />
      <Flex gap="2" align="flex-end">
        <Field.Root flex="1">
          <Field.Label fontSize="sm" fontWeight="medium">Last checked</Field.Label>
          <Input type="date" value={c.checkedOn ?? ''} onChange={(e) => onContent(node.id, { checkedOn: e.target.value || undefined })} />
        </Field.Root>
        <Button variant="outline" onClick={() => onContent(node.id, { checkedOn: daysFromToday(0) })}>Checked today</Button>
      </Flex>
      <LinksField links={c.links} onChange={(links) => onContent(node.id, { links })} />
    </>
  )
}

/** The panel for a step or group: type, title, fitting, content fields and size. */
export function StepPanel({ node, nodes, registry, offRoute, onStep, onContent, onDistribute, onUngroup, onDelete }: Props) {
  const d = node.data as StepData
  const isContainer = CONTAINER_TYPES.includes(d.typeKey)
  return (
    <Stack gap="3.5" p="6">
      {offRoute && <OffRouteNotice d={d} onChange={(anytime) => onStep(node.id, { anytime })} />}
      <NodeTypeSelect
        label="Type"
        value={d.typeKey}
        onChange={(v) => onStep(node.id, { typeKey: v })}
        specs={Object.values(registry.nodes).filter((s) => !OVERLAY_TYPES.includes(s.key) || s.key === d.typeKey)}
      />
      <TextField
        label={d.typeKey === 'group_box' ? 'Title (optional)' : 'Title'}
        placeholder={d.typeKey === 'group_box' ? 'Not shown on the map' : 'Short name for this step'}
        value={d.content.title}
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
      {isContainer && (
        <Box>
          <Button size="sm" variant="outline" onClick={() => onUngroup(node.id)}>Ungroup</Button>
          <Text fontSize="xs" color="fg.muted" mt="1.5">Removes the group and its border. The steps inside stay where they are.</Text>
        </Box>
      )}
      {!isContainer && <Text fontSize="xs" color="fg.muted" mt="-2">Resizing the shape by hand turns this off, and the title wraps.</Text>}
      {!isContainer && <StepContentFields node={node} nodes={nodes} d={d} registry={registry} onContent={onContent} />}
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

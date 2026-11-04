import { Box, Button, Checkbox, Field, Flex, Input, RadioGroup, Separator, Stack, Text } from '@chakra-ui/react'
import type { Registry } from '@ecm/graph-core'
import { MarkdownEditor } from '../MarkdownEditor'
import { NodeTypeSelect } from '../NodeTypeSelect'
import { DeleteButton } from '../StageControls'
import { CONTAINER_TYPES, OVERLAY_TYPES, type FlowNode, type StepData } from '../convert'
import { DeadlineField } from './DeadlineField'
import { daysFromToday } from './dates'
import { LinksField } from './LinksField'
import { SelectField } from './SelectField'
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
      <SelectField
        label="This step is not connected to the route"
        value={d.anytime ? 'anytime' : 'connect'}
        onChange={(v) => onChange(v === 'anytime')}
        options={[['connect', 'It needs to be connected to the route'], ['anytime', 'It does not need the route (can be done any time)']]}
      />
      <Text fontSize="xs" color="fg.muted" mt="1.5">
        {d.anytime ? 'This step is shown on the map without a route to it.' : 'Connect it to a step on the route, or choose that it does not need the route. Until then it is published as it is, and the roadmap is marked as needing review.'}
      </Text>
    </Box>
  )
}

/** The fields only a plain step has (not a group): details, who needs it, deadline, last checked and links. */
function StepContentFields({ node, d, registry, onContent }: { node: FlowNode; d: StepData; registry: Registry; onContent: Props['onContent'] }) {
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
      {!isContainer && <StepContentFields node={node} d={d} registry={registry} onContent={onContent} />}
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

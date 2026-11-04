import { Button, Heading, Separator, Stack, Text } from '@chakra-ui/react'
import type { FlowNode, StepData } from '../convert'
import { DeleteButton } from '../StageControls'

/** The id of the shared block a placement stands for, if the node is one. */
export function sharedBlockId(n: FlowNode): string | undefined {
  const raw = n.data.kind === 'step' ? (n.data as StepData).raw : undefined
  return (raw as { source?: string; blockId?: string } | undefined)?.source === 'block' ? (raw as { blockId: string }).blockId : undefined
}

/** The panel for a shared block placed in a roadmap: it is edited in the block itself, so this only links there. */
export function PlacedBlockPanel({ node, blockId, onDelete }: { node: FlowNode; blockId: string; onDelete: () => void }) {
  return (
    <Stack gap="3.5" p="6">
      <Heading as="h2" fontSize="lg" fontWeight="semibold">{(node.data as StepData).content.title}</Heading>
      <Text fontSize="sm" color="fg.muted">A shared block. Its steps are the same in every roadmap that places it, so they are changed in the block itself, and a roadmap always shows the newest published version.</Text>
      <Button asChild size="sm" variant="outline">
        <a href={`/admin/blocks/${blockId}`} target="_blank" rel="noreferrer">Edit shared block</a>
      </Button>
      <Text fontSize="sm" color="fg.muted">Connect it to the steps before and after it. The route enters at the block&apos;s entry step and leaves from its exit step.</Text>
      <Separator />
      <DeleteButton label="Remove from this roadmap" onClick={onDelete} />
    </Stack>
  )
}

/** The panel for one step inside a placed shared block: read-only, since its words and connectors come from the block. */
export function BlockStepPanel({ node, nodes }: { node: FlowNode; nodes: FlowNode[] }) {
  const d = node.data as StepData
  const group = nodes.find((n) => n.id === d.shared)
  return (
    <Stack gap="3.5" p="6">
      <Heading as="h2" fontSize="lg" fontWeight="semibold">{d.content.title}</Heading>
      <Text fontSize="sm" color="fg.muted">
        A step of the shared block {group ? `“${(group.data as StepData).content.title}”` : ''}. Its words, type and connectors come from the block and are the same in every roadmap. Its size is the block&apos;s, and where it sits comes from this roadmap&apos;s spacing preset (Compact, Balanced or Comfortable, in the toolbar at the bottom), so it is laid out again whenever the block or the preset changes. You can drag it to move it within this roadmap (only its position is kept here); Auto-arrange or choosing another preset puts it back where the preset says.
      </Text>
      {group && sharedBlockId(group) && (
        <Button asChild size="sm" variant="outline">
          <a href={`/admin/blocks/${sharedBlockId(group)}`} target="_blank" rel="noreferrer">Edit shared block</a>
        </Button>
      )}
    </Stack>
  )
}

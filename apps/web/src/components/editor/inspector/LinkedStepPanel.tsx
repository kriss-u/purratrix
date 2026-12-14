import { Badge, Box, Button, Flex, Stack, Text } from '@chakra-ui/react'
import type { FlowNode, StepData } from '../flow'

const FIELD_NAMES: Record<string, string> = {
  title: 'title', details: 'details', links: 'links', checkedOn: 'last checked', condition: 'who it is for', deadline: 'deadline', due: 'deadline', conditionText: 'note',
  typeKey: 'type', anytime: 'any time', autoFit: 'fit to text', startLine: 'start line', endLine: 'end line', titlePos: 'title place',
  x: 'place', y: 'place', w: 'size', h: 'size',
}

/** What the author sees as one change: the place and the size are each one thing, not two fields. */
const shown = (fields: string[]) => [...new Set(fields.map((f) => FIELD_NAMES[f] ?? f))]

/**
 * Shown above the step's fields when the step is an instance of a bucket step: which bucket it follows, which of its fields are its own, and how to take them
 * back or to cut the link. A field that is not listed follows the bucket, so changing the bucket changes it here.
 */
export function LinkedStepPanel({ node, bucketTitle, onReset, onResetAll, onDetach }: {
  node: FlowNode
  bucketTitle: string
  onReset: (nodeId: string, field: string) => void
  onResetAll: (nodeId: string) => void
  onDetach: (nodeId: string) => void
}) {
  const d = node.data as StepData
  if (!d.ref) return null
  const own = d.overrides ?? []
  const isRoot = !d.ref.anchorId
  // Resetting a name on the panel resets every field that name stands for (place is both x and y).
  const fieldsOf = (name: string) => own.filter((f) => (FIELD_NAMES[f] ?? f) === name)
  return (
    <Box px="6" pt="5" pb="4" borderBottomWidth="1px" borderColor="border.muted" bg="teal.50">
      <Stack gap="2.5">
        <Flex align="center" gap="2">
          <Badge colorPalette="teal" variant="solid">Linked</Badge>
          <Text fontSize="sm" fontWeight="semibold">{bucketTitle || 'Bucket'}</Text>
        </Flex>
        <Text fontSize="xs" color="fg.muted">
          {isRoot ? 'The root of an imported item. ' : 'A step of an imported item. '}
          Anything you do not change follows the bucket.
        </Text>
        {own.length > 0 ? (
          <Stack gap="1.5">
            <Text fontSize="xs" fontWeight="semibold">Changed here</Text>
            <Flex gap="1.5" wrap="wrap">
              {shown(own).map((name) => (
                <Button key={name} size="2xs" variant="outline" title="Go back to the bucket's value" onClick={() => fieldsOf(name).forEach((f) => onReset(node.id, f))}>
                  {name} ×
                </Button>
              ))}
            </Flex>
            <Button size="xs" variant="ghost" alignSelf="flex-start" onClick={() => onResetAll(node.id)}>Reset everything to the bucket</Button>
          </Stack>
        ) : (
          <Text fontSize="xs" color="fg.muted">Nothing is changed here yet.</Text>
        )}
        <Button size="xs" variant="outline" alignSelf="flex-start" onClick={() => onDetach(node.id)} title="Keeps the words and layout as they are now, and stops following the bucket">
          {isRoot ? 'Detach this item from the bucket' : 'Detach this step from the bucket'}
        </Button>
      </Stack>
    </Box>
  )
}

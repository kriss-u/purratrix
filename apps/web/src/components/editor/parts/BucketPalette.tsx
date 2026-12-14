import { Box, Button, Flex, Input, Stack, Text } from '@chakra-ui/react'
import { useState } from 'react'
import type { RoadmapDocT } from '@purratrix/graph-core'
import type { LibraryBucket } from '../editorTypes'

/** In a roadmap: the items that buckets offer, each with an Import button. The imported steps stay linked to the bucket. */
export function ImportList({ buckets, onImport }: { buckets: LibraryBucket[]; onImport: (bucketId: string, itemId: string) => boolean }) {
  const rows = buckets.map((b) => ({ b, items: (b.doc as RoadmapDocT).items ?? [] })).filter((r) => r.items.length)
  if (!rows.length) return null
  return (
    <Stack gap="1" mt="3">
      <Text fontSize="xs" fontWeight="semibold" color="fg.muted" mb="1">IMPORT FROM BUCKETS</Text>
      {rows.map(({ b, items }) => (
        <Box key={b.id}>
          <Text fontSize="xs" color="fg.muted" mb="1">{b.title}</Text>
          {items.map((i) => (
            <Flex key={i.id} align="center" gap="2" py="0.5">
              <Text fontSize="13px" flex="1" lineClamp={2}>{i.name}</Text>
              <Button size="2xs" variant="outline" onClick={() => onImport(b.id, i.id)} title="Adds linked copies of this item's steps and connectors to the middle of the map">Import</Button>
            </Flex>
          ))}
        </Box>
      ))}
    </Stack>
  )
}

/** In a bucket: the items roadmaps can import. Select steps (or a group) on the map and make them an item. */
export function ItemsPanel({ items, selectedCount, onMake, onRemove, onRename }: {
  items: NonNullable<RoadmapDocT['items']>
  selectedCount: number
  onMake: (name: string) => boolean
  onRemove: (id: string) => void
  onRename: (id: string, name: string) => void
}) {
  const [name, setName] = useState('')
  const [note, setNote] = useState<string | null>(null)
  return (
    <Stack gap="2" mt="3">
      <Text fontSize="xs" fontWeight="semibold" color="fg.muted">ITEMS ROADMAPS CAN IMPORT</Text>
      {items.length === 0 && <Text fontSize="xs" color="fg.muted">None yet. Select a step or a group on the map, name it, and make it an item.</Text>}
      {items.map((i) => (
        <Flex key={i.id} align="center" gap="1">
          <Input size="xs" defaultValue={i.name} onBlur={(e) => e.target.value.trim() && e.target.value !== i.name && onRename(i.id, e.target.value.trim())} aria-label="Item name" />
          <Button size="2xs" variant="ghost" onClick={() => onRemove(i.id)} aria-label={`Remove item ${i.name}`}>×</Button>
        </Flex>
      ))}
      <Input size="xs" placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} aria-label="New item name" />
      <Button
        size="xs"
        variant="outline"
        disabled={selectedCount === 0}
        onClick={() => {
          const ok = onMake(name)
          setNote(ok ? null : 'Select a step or a group first.')
          if (ok) setName('')
        }}
      >
        Make item from selection{selectedCount > 1 ? ` (${selectedCount})` : ''}
      </Button>
      {note && <Text fontSize="xs" color="fg.error">{note}</Text>}
    </Stack>
  )
}

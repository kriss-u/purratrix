import { Badge, Box, Button, Flex, Stack, Text } from '@chakra-ui/react'
import { LEGACY_MARKER_TYPES, BLOCK_TYPE_KEY, NODE_LEADER, termLabel, type Registry } from '@ecm/graph-core'
import { OVERLAY_TYPES } from '../convert'
import { STAGE_KEY } from '../editorConstants'
import type { Banner, LibraryBucket } from '../editorTypes'
import { PaletteSwatch } from '../PaletteSwatch'
import type { TermState } from '../RegistryContext'
import { BucketTitleField } from './BucketTitleField'
import { ImportList, ItemsPanel } from './BucketPalette'
import type { RoadmapDocT } from '@ecm/graph-core'
import { PaletteItem } from './PaletteItem'

type Props = {
  isBucket: boolean
  registry: Registry
  /** Roadmap: the buckets items can be imported from. */
  buckets?: LibraryBucket[]
  onImport?: (bucketId: string, itemId: string) => boolean
  /** Bucket: the items it offers and how to change them. */
  bucketItems?: { items: NonNullable<RoadmapDocT['items']>; selectedCount: number; onMake: (name: string) => boolean; onRemove: (id: string) => void; onRename: (id: string, name: string) => void }
  published: boolean
  armed: string | null
  /** The stored key that picks each node type (after the node leader key), by node type key. */
  chords?: Record<string, string>
  onToggle: (key: string) => void
  onDragStart: (key: string) => void
  // Roadmap header
  program: string
  degree: string
  termState: TermState
  onOpenTerm: () => void
  // Block header
  bucketTitle: string
  rename?: (title: string) => Promise<unknown>
  onBanner: (banner: Banner) => void
}

/** The left column: what is being edited (roadmap term or block title) and the palette of things to add to the map. */
export function PaletteSidebar({ isBucket, registry, buckets, onImport, bucketItems, published, armed, chords, onToggle, onDragStart, program, degree, termState, onOpenTerm, bucketTitle, rename, onBanner }: Props) {
  const specs = Object.values(registry.nodes).filter((s) => !OVERLAY_TYPES.includes(s.key) && !LEGACY_MARKER_TYPES.includes(s.key) && s.key !== BLOCK_TYPE_KEY)
  return (
    <Flex direction="column" w="260px" borderRightWidth="1px" borderColor="border.muted" flexShrink={0}>
      {isBucket ? (
        <BucketTitleField initialTitle={bucketTitle} published={published} rename={rename} onBanner={onBanner} />
      ) : (
        <Box px="5" pt="5" pb="4" borderBottomWidth="1px" borderColor="border.muted">
          <Text fontSize="lg" fontWeight="semibold" lineHeight="1.3">{program}, {(termState.degreeLevel && registry.degreeLevels?.[termState.degreeLevel]?.name) || degree}</Text>
          <Flex mt="2" gap="2" align="center" wrap="wrap">
            <Badge variant="outline" colorPalette="gray">{published ? 'Editing draft' : 'Draft'}</Badge>
            <Button size="2xs" variant="outline" onClick={onOpenTerm} title="The term and the dates of its deadlines">
              {termState.term ? termLabel(termState.term) : 'Set term'}
            </Button>
          </Flex>
        </Box>
      )}
      <Stack gap="1" p="3" overflowY="auto" flex="1">
        <Text fontSize="xs" fontWeight="semibold" color="fg.muted" mb="1">ADD TO MAP</Text>
        {!isBucket && (
          <PaletteItem dragKey={STAGE_KEY} label="Stage divider" armed={armed === STAGE_KEY} onClick={() => onToggle(STAGE_KEY)} onDragStart={onDragStart}>
            <Flex align="center" gap="3">
              <Flex w="48px" justify="center" flexShrink={0}><Box w="3px" h="20px" bg="black" /></Flex>
              <Text fontSize="13px">Stage divider</Text>
            </Flex>
          </PaletteItem>
        )}
        {specs.map((s) => (
          <PaletteItem key={s.key} dragKey={s.key} label={s.name} armed={armed === s.key} chord={chords?.[s.key] ? `${NODE_LEADER} ${chords[s.key]}` : undefined} onClick={() => onToggle(s.key)} onDragStart={onDragStart}>
            <Flex align="center" gap="3">
              <PaletteSwatch spec={s} />
              <Text fontSize="13px" truncate>{s.name}</Text>
            </Flex>
          </PaletteItem>
        ))}
        {!isBucket && buckets && onImport && <ImportList buckets={buckets} onImport={onImport} />}
        {bucketItems && <ItemsPanel {...bucketItems} />}
        <Text fontSize="sm" color="fg.muted" mt="3">Drag an item onto the canvas, or click it and then click where it should go. Esc cancels.</Text>
      </Stack>
    </Flex>
  )
}

import { Badge, Box, Button, Flex, Stack, Text } from '@chakra-ui/react'
import { LEGACY_MARKER_TYPES, BLOCK_TYPE_KEY, NODE_LEADER, termLabel, type Registry } from '@purratrix/graph-core'
import { OVERLAY_TYPES } from '../convert'
import { STAGE_KEY } from '../editorConstants'
import type { Banner, LibraryBucket } from '../editorTypes'
import { PaletteSwatch } from '../PaletteSwatch'
import type { TermState } from '../RegistryContext'
import { BucketTitleField } from './BucketTitleField'
import { ImportList, ItemsPanel } from './BucketPalette'
import type { RoadmapDocT } from '@purratrix/graph-core'
import { PaletteItem } from './PaletteItem'
import { placeLabel } from '@/lib/categories'
import { accessLabel, type RoadmapAccess } from '@/lib/access'
import { ConnectorRows, groupedStepTypes, StartEndRows } from '../../Legend'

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
  categoryPath: string[]
  termState: TermState
  onOpenTerm: () => void
  access: RoadmapAccess
  onOpenAccess: () => void
  // Block header
  bucketTitle: string
  rename?: (title: string) => Promise<unknown>
  onBanner: (banner: Banner) => void
}

/** The left column: what is being edited (roadmap term or block title) and the palette of things to add to the map. */
export function PaletteSidebar({ isBucket, registry, buckets, onImport, bucketItems, published, armed, chords, onToggle, onDragStart, categoryPath, termState, onOpenTerm, access, onOpenAccess, bucketTitle, rename, onBanner }: Props) {
  // Grouped like the legend (main route, tasks under a step, notes and goals, grouping). Shared blocks are added from "Import" below, not placed empty.
  const groups = groupedStepTypes(registry)
    .map((g) => ({ ...g, types: g.types.filter((s) => !OVERLAY_TYPES.includes(s.key) && !LEGACY_MARKER_TYPES.includes(s.key) && s.key !== BLOCK_TYPE_KEY) }))
    .filter((g) => g.types.length > 0)
  return (
    <Flex direction="column" w="260px" borderRightWidth="1px" borderColor="border.muted" flexShrink={0}>
      {isBucket ? (
        <BucketTitleField initialTitle={bucketTitle} published={published} rename={rename} onBanner={onBanner} />
      ) : (
        <Box px="5" pt="5" pb="4" borderBottomWidth="1px" borderColor="border.muted">
          <Text fontSize="lg" fontWeight="semibold" lineHeight="1.3">{placeLabel(categoryPath)}</Text>
          <Flex mt="2" gap="2" align="center" wrap="wrap">
            <Badge variant="outline" colorPalette="gray">{published ? 'Editing draft' : 'Draft'}</Badge>
            <Button size="2xs" variant="outline" onClick={onOpenTerm} title="The term and the dates of its deadlines">
              {termState.term ? termLabel(termState.term, registry.periods) : 'Set term'}
            </Button>
            <Button size="2xs" variant="outline" onClick={onOpenAccess} title="Who can open this roadmap" maxW="full">
              <Text as="span" truncate>Open to: {accessLabel(access, registry.attributes ?? {})}</Text>
            </Button>
          </Flex>
        </Box>
      )}
      <Stack gap="1" p="3" overflowY="auto" flex="1">
        <Text fontSize="xs" fontWeight="semibold" color="fg.muted" mb="1">ADD TO MAP</Text>
        {!isBucket && (
          <PaletteItem dragKey={STAGE_KEY} label="Stage divider" description={registry.connectors['stage_divider']?.meaning || 'A new stage starts here'} armed={armed === STAGE_KEY} onClick={() => onToggle(STAGE_KEY)} onDragStart={onDragStart}>
            <Flex align="center" gap="3">
              <Flex w="48px" justify="center" flexShrink={0}><Box w="3px" h="20px" bg="black" /></Flex>
              <Text fontSize="13px">Stage divider</Text>
            </Flex>
          </PaletteItem>
        )}
        {groups.map((g) => (
          <Box key={g.key} mt="2">
            <Text fontSize="11px" fontWeight="semibold" color="fg.muted" px="2" mb="0.5">{g.name}</Text>
            {g.types.map((s) => (
              <PaletteItem key={s.key} dragKey={s.key} label={s.name} description={s.meaning} armed={armed === s.key} chord={chords?.[s.key] ? `${NODE_LEADER} ${chords[s.key]}` : undefined} onClick={() => onToggle(s.key)} onDragStart={onDragStart}>
                <Flex align="center" gap="3">
                  <PaletteSwatch spec={s} />
                  <Text fontSize="13px" fontWeight="medium" truncate>{s.name}</Text>
                </Flex>
              </PaletteItem>
            ))}
          </Box>
        ))}
        {!isBucket && buckets && onImport && <ImportList buckets={buckets} onImport={onImport} />}
        {bucketItems && <ItemsPanel {...bucketItems} />}
        <Text fontSize="sm" color="fg.muted" mt="3">Drag an item onto the canvas, or click it and then click where it should go. Esc cancels.</Text>
        {/* What each kind of line looks like and means. Lines are not placed from here: they are drawn from a step's connection points (and their type picked on the toolbar). */}
        <Box mt="4" pt="3" borderTopWidth="1px" borderColor="border.muted" aria-label="Lines" role="group">
          <Text fontSize="xs" fontWeight="semibold" color="fg.muted" mb="1">LINES</Text>
          <ConnectorRows registry={registry} />
          <StartEndRows />
          <Text fontSize="11px" color="fg.muted" mt="1.5">Draw a line by dragging from a dot on a step to another step. Pick its type on the toolbar.</Text>
        </Box>
      </Stack>
    </Flex>
  )
}

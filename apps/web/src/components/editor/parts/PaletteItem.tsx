import { Box, Flex, Text } from '@chakra-ui/react'
import type { DragEvent } from 'react'
import { DRAG_TYPE, STAGE_KEY } from '../editorConstants'

let blankImage: HTMLImageElement | undefined
const blank = () => (blankImage ??= Object.assign(new Image(), { src: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' }))

/**
 * A palette card: its drawing and name, and under them what it means (the same words as the legend), so an author knows what each kind is for before
 * placing it. Drag it onto the canvas, or click it to add at the centre of the view.
 */
export function PaletteItem({ dragKey, label, description, armed, chord, onClick, onDragStart, children }: { dragKey: string; label: string; /** What it means, shown under the name. */ description?: string; armed: boolean; /** The keys that pick this item, shown at the end of the card (such as "T S"). */ chord?: string; onClick: () => void; onDragStart: (key: string) => void; children: React.ReactNode }) {
  return (
    <Flex
      as="button"
      draggable
      onDragStart={(e: DragEvent) => {
        e.dataTransfer.setData(DRAG_TYPE, dragKey)
        e.dataTransfer.effectAllowed = 'copy'
        // The node is drawn on the canvas as it is dragged over it, so the browser's own drag picture is hidden (stages have no such node).
        if (dragKey !== STAGE_KEY) e.dataTransfer.setDragImage(blank(), 0, 0)
        onDragStart(dragKey)
      }}
      onClick={onClick}
      aria-pressed={armed}
      aria-label={`Place ${label}`}
      title={description ? `${label}: ${description}` : label}
      align="center"
      w="full"
      minH="34px"
      px="2"
      py={description ? '1.5' : undefined}
      textAlign="start"
      borderRadius="md"
      cursor="grab"
      bg={armed ? 'bg.muted' : undefined}
      boxShadow={armed ? 'inset 0 0 0 1.5px var(--chakra-colors-border-inverted)' : undefined}
      _hover={{ bg: 'bg.muted' }}
      _active={{ cursor: 'grabbing' }}
    >
      <Box pointerEvents="none" minW="0">
        {children}
        {description && <Text fontSize="11px" lineHeight="1.35" color="fg.muted" mt="0.5" lineClamp="2">{description}</Text>}
      </Box>
      {chord && (
        <Box as="kbd" ml="auto" flexShrink={0} pointerEvents="none" fontSize="10px" fontWeight="semibold" fontFamily="inherit" color="fg.muted" px="1.5" py="0.5" borderWidth="1px" borderColor="border.muted" borderBottomWidth="2px" borderRadius="sm" aria-label={`Shortcut ${chord}`}>
          {chord}
        </Box>
      )}
    </Flex>
  )
}

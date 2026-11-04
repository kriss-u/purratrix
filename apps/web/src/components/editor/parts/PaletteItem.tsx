import { Box, Flex } from '@chakra-ui/react'
import type { DragEvent } from 'react'
import { DRAG_TYPE } from '../editorConstants'

/** A palette card. Drag it onto the canvas, or click it to add at the centre of the view. */
export function PaletteItem({ dragKey, label, armed, onClick, onDragStart, children }: { dragKey: string; label: string; armed: boolean; onClick: () => void; onDragStart: () => void; children: React.ReactNode }) {
  return (
    <Flex
      as="button"
      draggable
      onDragStart={(e: DragEvent) => {
        e.dataTransfer.setData(DRAG_TYPE, dragKey)
        e.dataTransfer.effectAllowed = 'copy'
        onDragStart()
      }}
      onClick={onClick}
      aria-pressed={armed}
      aria-label={`Place ${label}`}
      title={label}
      align="center"
      w="full"
      h="34px"
      px="2"
      borderRadius="md"
      cursor="grab"
      bg={armed ? 'bg.muted' : undefined}
      boxShadow={armed ? 'inset 0 0 0 1.5px var(--chakra-colors-border-inverted)' : undefined}
      _hover={{ bg: 'bg.muted' }}
      _active={{ cursor: 'grabbing' }}
    >
      <Box pointerEvents="none">{children}</Box>
    </Flex>
  )
}

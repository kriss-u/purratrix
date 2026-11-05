import { Box, Button, Flex, Text } from '@chakra-ui/react'
import type { LevelRow } from './types'

type Props = {
  levels: LevelRow[]
  level: LevelRow | undefined
  onSelect: (key: string) => void
  onAdd: () => void
  onRename: () => void
  onArchive: () => void
}

/** The degree level buttons, with add, rename and archive for the chosen level. */
export function LevelPicker({ levels, level, onSelect, onAdd, onRename, onArchive }: Props) {
  return (
    <Box>
      <Text fontSize="sm" fontWeight="medium" mb="2">Degree level</Text>
      <Flex gap="2" wrap="wrap" align="center">
        {levels.map((l) => (
          <Button key={l.key} size="sm" variant={l.key === level?.key ? 'solid' : 'outline'} onClick={() => onSelect(l.key)}>{l.name}{l.abbreviation ? ` (${l.abbreviation})` : ''}</Button>
        ))}
        <Button size="sm" variant="ghost" onClick={onAdd}>Add a degree level</Button>
      </Flex>
      {level && (
        <Flex gap="2" mt="2" align="center">
          <Text fontSize="xs" color="gray.600">{level.inUse > 0 ? `${level.inUse} roadmap${level.inUse === 1 ? '' : 's'} use${level.inUse === 1 ? 's' : ''} this level.` : 'No roadmaps use this level yet.'}</Text>
          <Button size="2xs" variant="ghost" onClick={onRename}>Edit</Button>
          <Button size="2xs" variant="ghost" onClick={onArchive} title={level.inUse > 0 ? 'Roadmaps still use this level, so it cannot be archived yet' : 'Stop offering this degree level'}>Archive level</Button>
        </Flex>
      )}
    </Box>
  )
}

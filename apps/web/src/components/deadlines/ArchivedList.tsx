import { Badge, Box, Button, Flex, Stack, Text } from '@chakra-ui/react'
import { RevertIcon } from '../editor/icons'
import type { DeadlineTypeRow } from './types'

/** The archived deadlines, each with a Restore button. */
export function ArchivedList({ types, onRestore }: { types: DeadlineTypeRow[]; onRestore: (t: DeadlineTypeRow) => void }) {
  return (
    <Box>
      <Text fontWeight="semibold" mb="2">Archived</Text>
      <Stack gap="2">
        {types.map((t) => (
          <Flex key={t.key} align="center" gap="3">
            <Text>{t.name}</Text>
            <Badge variant="outline">Archived</Badge>
            <Button size="xs" variant="outline" onClick={() => onRestore(t)}><RevertIcon />Restore</Button>
          </Flex>
        ))}
      </Stack>
    </Box>
  )
}

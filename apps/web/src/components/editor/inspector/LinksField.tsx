import { Box, Button, Stack, Text } from '@chakra-ui/react'
import { LinkRow } from './LinkRow'

/** A link on a step. */
export type Link = {
  /** What the link says. */
  label: string
  /** Where it goes. */
  url: string
}

/** The "Official links" list of a step: one card per link, and a button to add another. */
export function LinksField({ links, onChange }: { links: Link[]; onChange: (links: Link[]) => void }) {
  return (
    <Box>
      <Text fontSize="sm" fontWeight="medium">Official links</Text>
      <Text fontSize="xs" color="fg.muted" mb="2">Pages readers should visit for this step.</Text>
      <Stack gap="2">
        {links.map((l, i) => (
          <LinkRow
            key={i}
            link={l}
            onChange={(patch) => onChange(links.map((x, j) => (j === i ? { ...x, ...patch } : x)))}
            onRemove={() => onChange(links.filter((_, j) => j !== i))}
          />
        ))}
        <Button size="xs" variant="outline" alignSelf="flex-start" onClick={() => onChange([...links, { label: '', url: '' }])}>
          + Add link
        </Button>
      </Stack>
    </Box>
  )
}

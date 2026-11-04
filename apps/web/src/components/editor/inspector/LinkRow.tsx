import { Flex, IconButton, Input, Stack } from '@chakra-ui/react'

/** One official link: the link text on top, the address underneath in a quieter style, in a single bordered card. */
export function LinkRow({ link, onChange, onRemove }: { link: { label: string; url: string }; onChange: (patch: Partial<{ label: string; url: string }>) => void; onRemove: () => void }) {
  return (
    <Flex
      align="flex-start"
      gap="1"
      borderWidth="1px"
      borderColor="border"
      borderRadius="md"
      pl="3"
      pr="1"
      py="1"
      bg="white"
      _focusWithin={{ borderColor: 'border.inverted', boxShadow: '0 0 0 1px var(--chakra-colors-border-inverted)' }}
    >
      <Stack gap="0" flex="1" minW="0">
        <Input
          variant="subtle"
          bg="transparent"
          size="sm"
          px="0"
          h="7"
          fontWeight="medium"
          placeholder="Link text, e.g. Admissions page"
          aria-label="Link text"
          value={link.label}
          _focus={{ boxShadow: 'none', outline: 'none' }}
          onChange={(e) => onChange({ label: e.target.value })}
        />
        <Input
          variant="subtle"
          bg="transparent"
          size="xs"
          px="0"
          h="6"
          color="fg.muted"
          fontFamily="mono"
          placeholder="https://"
          aria-label="Link address"
          value={link.url}
          _focus={{ boxShadow: 'none', outline: 'none' }}
          onChange={(e) => onChange({ url: e.target.value })}
        />
      </Stack>
      <IconButton aria-label="Remove link" size="2xs" variant="ghost" color="fg.muted" onClick={onRemove}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </IconButton>
    </Flex>
  )
}

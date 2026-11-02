import { Flex, Text } from '@chakra-ui/react'
import NextLink from 'next/link'

/**
 * The Edu Career Map mark and wordmark: a brand square with a stepped path ending in a dot. `compact` shows only the mark.
 */
export function Logo({ href = '/', compact = false }: { href?: string; compact?: boolean }) {
  const size = compact ? 28 : 36
  return (
    <NextLink href={href} aria-label="Edu Career Map home">
      <Flex align="center" gap="3">
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden>
          <rect width="36" height="36" rx="5" fill="#000" />
          <path d="M9 27v-6h6v-6h6" stroke="#fff" strokeWidth="3" fill="none" strokeLinejoin="round" />
          <circle cx="26" cy="12" r="3" fill="#fff" />
        </svg>
        {!compact && (
          <Text fontSize="2xl" fontWeight="semibold" letterSpacing="-0.01em">
            Edu Career Map
          </Text>
        )}
      </Flex>
    </NextLink>
  )
}

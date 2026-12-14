import { Flex, Text } from '@chakra-ui/react'
import NextLink from 'next/link'

/**
 * The Purratrix mark and wordmark: a cat's head drawn as one stepped path, like a route, that ends in a dot. `compact` shows only the mark.
 */
export function Logo({ href = '/', compact = false }: { href?: string; compact?: boolean }) {
  const size = compact ? 28 : 36
  return (
    <NextLink href={href} aria-label="Purratrix home">
      <Flex align="center" gap="3">
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden>
          <rect width="36" height="36" rx="5" fill="#000" />
          <path d="M9 28V9.5l5.5 5.5h7L27 9.5V22" stroke="#fff" strokeWidth="3" fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx="27" cy="27.5" r="3" fill="#fff" />
          <circle cx="14.5" cy="21" r="1.6" fill="#fff" />
          <circle cx="21.5" cy="21" r="1.6" fill="#fff" />
        </svg>
        {!compact && (
          <Text fontSize="2xl" fontWeight="semibold" letterSpacing="-0.01em">
            Purratrix
          </Text>
        )}
      </Flex>
    </NextLink>
  )
}

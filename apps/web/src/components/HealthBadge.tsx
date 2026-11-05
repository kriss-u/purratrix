import { Flex, Text } from '@chakra-ui/react'

/**
 * A roadmap's health: a green check with "Healthy", or a yellow warning with "Needs review".
 */
export function HealthBadge({ needsReview }: { needsReview: boolean }) {
  return (
    <Flex as="span" align="center" gap="1.5" display="inline-flex" color={needsReview ? 'orange.700' : 'gray.700'} fontWeight={needsReview ? 'medium' : undefined}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {needsReview ? (
          <>
            <path d="M12 3.5 2.5 20h19L12 3.5Z" fill="#facc15" stroke="#a16207" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M12 10v5" stroke="#713f12" strokeWidth="2" strokeLinecap="round" />
            <circle cx="12" cy="17.6" r="1.1" fill="#713f12" />
          </>
        ) : (
          <>
            <circle cx="12" cy="12" r="9.5" fill="#22c55e" />
            <path d="m7.6 12.3 3 3 5.8-6.2" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
      </svg>
      <Text as="span" fontSize="sm">{needsReview ? 'Needs review' : 'Healthy'}</Text>
    </Flex>
  )
}

import { Box, Container, Flex, Link, Text } from '@chakra-ui/react'

/**
 * The public footer. Kept to a thin strip so the roadmap graph keeps the space.
 */
export function SiteFooter({ wide = false }: { wide?: boolean }) {
  return (
    <Box as="footer" borderTopWidth="1px" borderColor="gray.100" mt={wide ? '0' : '4'} py="3">
      <Container maxW={wide ? 'none' : '1280px'} px={wide ? '4' : '0'}>
        <Flex justify="space-between" align="baseline" wrap="wrap" columnGap="6" rowGap="1" fontSize="xs" color="gray.600">
          <Text>
            Powered by{' '}
            <Link href="https://purratrix.nepcodex.com" fontWeight="semibold" color="black" target="_blank" rel="noopener">
              Purratrix
            </Link>
          </Text>
          <Text>Always confirm dates and rules on the official pages linked from each step.</Text>
        </Flex>
      </Container>
    </Box>
  )
}

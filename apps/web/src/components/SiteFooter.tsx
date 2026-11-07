import { Box, Container, Flex, Text } from '@chakra-ui/react'

/**
 * The public footer with the disclaimer that the project is not run by LSU. Kept to a thin strip so the roadmap graph keeps the space.
 */
export function SiteFooter({ wide = false }: { wide?: boolean }) {
  return (
    <Box as="footer" borderTopWidth="1px" borderColor="gray.100" mt={wide ? '0' : '4'} py="3">
      <Container maxW={wide ? 'none' : '1280px'} px={wide ? '4' : '0'}>
        <Flex justify="space-between" align="baseline" wrap="wrap" columnGap="6" rowGap="1" fontSize="xs" color="gray.600">
          <Text fontWeight="semibold" color="black">Edu Career Map</Text>
          <Text>Not run by or affiliated with LSU. Always confirm dates and rules on official LSU pages.</Text>
        </Flex>
      </Container>
    </Box>
  )
}

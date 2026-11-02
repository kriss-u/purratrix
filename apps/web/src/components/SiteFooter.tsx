import { Box, Container, Flex, Text } from '@chakra-ui/react'

/**
 * The public footer with the disclaimer that the project is not run by LSU.
 */
export function SiteFooter() {
  return (
    <Box as="footer" borderTopWidth="1px" borderColor="gray.100" mt="16" py="8">
      <Container maxW="1280px" px="0">
        <Flex justify="space-between" align="baseline" wrap="wrap" gap="3">
          <Flex gap="6" align="baseline" fontSize="sm">
            <Text fontWeight="semibold">Edu Career Map</Text>
            <Text>About</Text>
            <Text>Sources</Text>
            <Text>Contact</Text>
            <Text>Accessibility</Text>
          </Flex>
          <Text fontSize="sm" color="gray.600">
            Student project
          </Text>
        </Flex>
        <Text fontSize="sm" color="gray.600" mt="5">
          Not run by or affiliated with LSU. Always confirm dates and rules on official LSU pages.
        </Text>
      </Container>
    </Box>
  )
}

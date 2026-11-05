import { Box, Container, Flex, Text } from '@chakra-ui/react'

/**
 * The public footer with the disclaimer that the project is not run by LSU. Kept to a thin strip so the roadmap graph keeps the space.
 */
export function SiteFooter() {
  return (
    <Box as="footer" borderTopWidth="1px" borderColor="gray.100" mt="4" py="3">
      <Container maxW="1280px" px="0">
        <Flex justify="space-between" align="baseline" wrap="wrap" columnGap="6" rowGap="1" fontSize="xs" color="gray.600">
          <Flex gap="4" align="baseline">
            <Text fontWeight="semibold" color="black">Edu Career Map</Text>
            <Text>About</Text>
            <Text>Sources</Text>
            <Text>Contact</Text>
            <Text>Accessibility</Text>
            <Text>Student project</Text>
          </Flex>
          <Text>Not run by or affiliated with LSU. Always confirm dates and rules on official LSU pages.</Text>
        </Flex>
      </Container>
    </Box>
  )
}

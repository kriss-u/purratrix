import { Box, Button, Container, Flex } from '@chakra-ui/react'
import NextLink from 'next/link'
import { Logo } from './Logo'

/**
 * The public top bar with the logo, main links and the editor sign in entry.
 */
export function SiteHeader() {
  return (
    <Box as="header" borderBottomWidth="1px" borderColor="gray.100" bg="white">
      <Container maxW="1280px" px="0">
        <Flex h="71px" align="center" justify="space-between">
          <Flex align="center" gap="10">
            <Logo />
            <Flex as="nav" gap="7" fontWeight="medium" fontSize="md" aria-label="Main">
              <NextLink href="/">Programs</NextLink>
              <NextLink href="/#how-it-works">How it works</NextLink>
            </Flex>
          </Flex>
          <Button asChild size="sm" bg="black" color="white" _hover={{ bg: 'gray.800' }} borderRadius="md">
            <NextLink href="/admin/login">Editor sign in</NextLink>
          </Button>
        </Flex>
      </Container>
    </Box>
  )
}

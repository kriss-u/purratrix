import { Badge, Box, Button, Flex, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { Logo } from './Logo'
import { SignOutButton } from './SignOutButton'

const NAV = ['Roadmaps', 'Shared nodes', 'Node types', 'Reports', 'Sources', 'Settings']

/**
 * Admin top bar with the Admin badge, section navigation and the signed in editor.
 */
export function AdminHeader({ email }: { email: string }) {
  const initials = email.slice(0, 2).toUpperCase()
  return (
    <Box borderBottomWidth="1px" borderColor="gray.100">
      <Flex maxW="1280px" mx="auto" h="71px" align="center" justify="space-between">
        <Flex align="center" gap="5">
          <Logo href="/admin" />
          <Badge variant="outline" borderColor="black" color="black" borderRadius="sm" px="2">Admin</Badge>
          <Flex gap="2" ml="2" as="nav" aria-label="Admin">
            {NAV.map((item) =>
              item === 'Roadmaps' ? (
                <Button key={item} asChild size="sm" bg="black" color="white" _hover={{ bg: 'gray.800' }}>
                  <NextLink href="/admin">{item}</NextLink>
                </Button>
              ) : (
                <Button key={item} size="sm" variant="ghost" disabled>{item}</Button>
              ),
            )}
          </Flex>
        </Flex>
        <Flex align="center" gap="4">
          <Text fontWeight="medium">{email}, editor</Text>
          <Flex w="40px" h="40px" borderRadius="full" bg="black" color="white" align="center" justify="center" fontWeight="semibold" aria-hidden>{initials}</Flex>
          <SignOutButton />
        </Flex>
      </Flex>
    </Box>
  )
}

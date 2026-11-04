import { Badge, Box, Button, Flex, Stack, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { Logo } from './Logo'
import { SignOutButton } from './SignOutButton'

const NAV = ['Roadmaps', 'Programs', 'Deadlines', 'Shared nodes', 'Node types', 'Reports', 'Sources', 'Settings']
const LINKS: Record<string, string> = { Roadmaps: '/admin', Programs: '/admin/programs', Deadlines: '/admin/deadlines', 'Shared nodes': '/admin/blocks' }

/**
 * The admin page frame: a sidebar on the left with the Admin badge, section navigation and the signed in editor, and the page's content beside it.
 * `current` names the section to highlight.
 */
export function AdminShell({ email, current, children }: { email: string; current: string; children: React.ReactNode }) {
  const initials = email.slice(0, 2).toUpperCase()
  return (
    <Flex minH="100vh">
      <Flex
        as="aside"
        direction="column"
        w="240px"
        flexShrink={0}
        position="sticky"
        top="0"
        h="100vh"
        px="4"
        py="5"
        borderRightWidth="1px"
        borderColor="gray.100"
      >
        <Flex align="center" gap="3" px="2" mb="6">
          <Logo href="/admin" compact />
          <Badge variant="outline" borderColor="black" color="black" borderRadius="sm" px="2">Admin</Badge>
        </Flex>
        <Stack as="nav" aria-label="Admin" gap="1" flex="1" overflowY="auto">
          {NAV.map((item) =>
            LINKS[item] ? (
              <Button key={item} asChild size="sm" variant={item === current ? 'solid' : 'ghost'} justifyContent="flex-start" w="full" aria-current={item === current ? 'page' : undefined}>
                <NextLink href={LINKS[item]!}>{item}</NextLink>
              </Button>
            ) : (
              <Button key={item} size="sm" variant="ghost" justifyContent="flex-start" w="full" disabled>{item}</Button>
            ),
          )}
        </Stack>
        <Stack gap="3" pt="4" borderTopWidth="1px" borderColor="gray.100">
          <Flex align="center" gap="3" minW="0">
            <Flex w="36px" h="36px" flexShrink={0} borderRadius="full" bg="gray.100" align="center" justify="center" fontWeight="semibold" fontSize="sm" aria-hidden>{initials}</Flex>
            <Box minW="0">
              <Text fontWeight="medium" fontSize="sm" truncate title={email}>{email}</Text>
              <Text fontSize="xs" color="gray.600">Editor</Text>
            </Box>
          </Flex>
          <SignOutButton />
        </Stack>
      </Flex>
      <Box as="main" flex="1" minW="0">
        <Box maxW="1100px" mx="auto" px="8" pt="10" pb="16">{children}</Box>
      </Box>
    </Flex>
  )
}

import { Badge, Box, Button, Flex, Link, Stack, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'
import { Logo } from './Logo'
import { SignOutButton } from './SignOutButton'

const NAV = ['Roadmaps', 'Categories', 'Schedules', 'Buckets', 'Node types', 'Attributes', 'Labels', 'Users']
const LINKS: Record<string, string> = { Roadmaps: '/admin', Categories: '/admin/categories', Schedules: '/admin/schedules', Buckets: '/admin/buckets', 'Node types': '/admin/node-types', Attributes: '/admin/attributes', Labels: '/admin/labels', Users: '/admin/users' }
/** Sections only some roles may open; the rest need content:write, which every admin page already checks. */
const NEEDS: Record<string, string> = { Users: 'users:manage' }

const ShellViewer = graphql(`
  query AdminShellViewer {
    viewer {
      roles
      permissions
    }
  }
`)

/**
 * The admin page frame: a sidebar on the left with the Admin badge, the sections the viewer may open and who is signed in, and the page's content beside it.
 * `current` names the section to highlight.
 */
export async function AdminShell({ email, current, children }: { email: string; current: string; children: React.ReactNode }) {
  const initials = email.slice(0, 2).toUpperCase()
  const { viewer } = await serverQuery(ShellViewer)
  const permissions = viewer?.permissions ?? []
  const roleLabel = viewer?.roles.includes('admin') ? 'Admin' : 'Editor'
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
          <Link asChild ml="auto" p="1.5" borderRadius="md" color="gray.700" _hover={{ color: 'black', bg: 'gray.100' }} aria-label="View website" title="View website">
            <NextLink href="/">
              <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M9 3h4v4M13 3L7.5 8.5M12 9.5V12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h2.5" />
              </svg>
            </NextLink>
          </Link>
        </Flex>
        <Stack as="nav" aria-label="Admin" gap="1" flex="1" overflowY="auto">
          {NAV.filter((item) => !NEEDS[item] || permissions.includes(NEEDS[item]!)).map((item) =>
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
              <Text fontSize="xs" color="gray.600">{roleLabel}</Text>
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

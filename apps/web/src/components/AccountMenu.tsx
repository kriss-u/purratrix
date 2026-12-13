'use client'

import { Box, Flex, Menu, Portal, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useRouter } from 'next/navigation'
import { graphql } from '@/gql'
import { initials } from '@/lib/initials'

const SignOutMutation = graphql(`
  mutation AccountSignOut {
    signOut
  }
`)

/**
 * The signed in person in the top bar, as in the hi-fi: a black circle with their initials and their name. It opens a menu with their settings and sign out.
 */
export function AccountMenu({ name, email, permissions = [] }: { name: string; email: string; permissions?: readonly string[] }) {
  const router = useRouter()
  const [signOut] = useMutation(SignOutMutation)
  return (
    <Menu.Root
      positioning={{ placement: 'bottom-end' }}
      onSelect={async (d) => {
        if (d.value === 'settings') router.push('/profile')
        if (d.value === 'admin') router.push('/admin')
        if (d.value === 'users') router.push('/admin/users')
        if (d.value === 'signout') {
          // The answer is the provider's end-session page, so its session ends too, or the home page.
          const result = await signOut().catch(() => null)
          window.location.assign(result?.data?.signOut ?? '/')
        }
      }}
    >
      <Menu.Trigger asChild>
        <Flex as="button" align="center" gap="3" aria-label={`Account menu for ${name || email}`} cursor="pointer">
          <Flex w="40px" h="40px" borderRadius="full" bg="black" color="white" align="center" justify="center" fontSize="sm" fontWeight="semibold" aria-hidden>
            {initials(name, email)}
          </Flex>
          <Text fontWeight="medium" display={{ base: 'none', sm: 'block' }}>{name || email}</Text>
        </Flex>
      </Menu.Trigger>
      <Portal>
        <Menu.Positioner>
          <Menu.Content minW="44">
            <Box px="3" py="2" fontSize="xs" color="fg.muted" borderBottomWidth="1px" borderColor="border.muted" mb="1">{email}</Box>
            {permissions.includes('content:write') && <Menu.Item value="admin">Open editor</Menu.Item>}
            {permissions.includes('users:manage') && <Menu.Item value="users">Users</Menu.Item>}
            <Menu.Item value="settings">Settings</Menu.Item>
            <Menu.Item value="signout">Sign out</Menu.Item>
          </Menu.Content>
        </Menu.Positioner>
      </Portal>
    </Menu.Root>
  )
}

'use client'

import { Badge, Checkbox, Flex, Table, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'
import { matchesSearch, TableFilters } from './TableFilters'

const UpdateAccessMutation = graphql(`
  mutation UpdateUserAccess($userId: PublicID!, $roles: [String!], $disabled: Boolean) {
    updateUserAccess(userId: $userId, roles: $roles, disabled: $disabled) {
      id
      roles
      disabled
    }
  }
`)

export type UserRow = {
  id: string
  email: string
  name: string
  roles: string[]
  providerRoles: string[]
  disabled: boolean
  lastSignInAt?: string | null
  createdAt: string
}

const ROLES = [
  { key: 'editor', label: 'Editor' },
  { key: 'admin', label: 'Admin' },
] as const

const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'Never')

/**
 * The account list. Each role granted here is a checkbox; a role the identity provider grants shows as a badge instead, since it can only be
 * taken away there. The API refuses an admin removing their own admin role or disabling themselves; the boxes say so up front.
 */
export function UsersAdmin({ users, selfId }: { users: UserRow[]; selfId: string }) {
  const router = useRouter()
  const [update, { loading }] = useMutation(UpdateAccessMutation)
  const [search, setSearch] = useState('')
  const [error, setError] = useState<string | null>(null)

  const save = async (user: UserRow, change: { roles?: string[]; disabled?: boolean }) => {
    setError(null)
    const result = await update({ variables: { userId: user.id, ...change } }).catch((e: Error) => ({ error: e }))
    if ('error' in result && result.error) setError(result.error.message)
    router.refresh()
  }

  const rows = users.filter((u) => matchesSearch(search, u.email, u.name))
  return (
    <>
      <TableFilters search={search} onSearch={setSearch} placeholder="Search by name or email" shown={rows.length} total={users.length} />
      {error && <Text role="alert" color="fg.error" fontSize="sm" mb="3">{error}</Text>}
      <Table.Root size="sm" variant="line">
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeader>Person</Table.ColumnHeader>
            {ROLES.map((r) => <Table.ColumnHeader key={r.key}>{r.label}</Table.ColumnHeader>)}
            <Table.ColumnHeader>Signed in</Table.ColumnHeader>
            <Table.ColumnHeader>Active</Table.ColumnHeader>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {rows.map((user) => {
            const self = user.id === selfId
            return (
              <Table.Row key={user.id} opacity={user.disabled ? 0.55 : 1}>
                <Table.Cell>
                  <Text fontWeight="medium">{user.name || user.email}{self && <Text as="span" color="gray.600" fontWeight="normal"> (you)</Text>}</Text>
                  {user.name && <Text fontSize="xs" color="gray.600">{user.email}</Text>}
                </Table.Cell>
                {ROLES.map((role) => {
                  const granted = user.roles.includes(role.key)
                  const fromProvider = user.providerRoles.includes(role.key)
                  const locked = loading || (self && role.key === 'admin' && granted)
                  return (
                    <Table.Cell key={role.key}>
                      <Flex align="center" gap="2">
                        <Checkbox.Root
                          checked={granted}
                          disabled={locked}
                          aria-label={`${role.label} for ${user.email}`}
                          onCheckedChange={(e) => save(user, { roles: e.checked ? [...user.roles, role.key] : user.roles.filter((r) => r !== role.key) })}
                        >
                          <Checkbox.HiddenInput />
                          <Checkbox.Control />
                        </Checkbox.Root>
                        {fromProvider && <Badge size="sm" variant="outline" title="Granted by your identity provider">via provider</Badge>}
                      </Flex>
                    </Table.Cell>
                  )
                })}
                <Table.Cell><Text fontSize="sm">{when(user.lastSignInAt)}</Text></Table.Cell>
                <Table.Cell>
                  <Checkbox.Root
                    checked={!user.disabled}
                    disabled={loading || self}
                    aria-label={`${user.email} may sign in`}
                    onCheckedChange={(e) => save(user, { disabled: !e.checked })}
                  >
                    <Checkbox.HiddenInput />
                    <Checkbox.Control />
                  </Checkbox.Root>
                </Table.Cell>
              </Table.Row>
            )
          })}
        </Table.Body>
      </Table.Root>
    </>
  )
}

'use client'

import { Badge, Checkbox, Flex, Input, NativeSelect, Table, Text } from '@chakra-ui/react'
import type { Attributes, AttributeSpec } from '@purratrix/graph-core'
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

const SetValuesMutation = graphql(`
  mutation SetMemberValues($userId: PublicID!, $values: JSON!) {
    setMemberValues(userId: $userId, values: $values) {
      id
      answers
    }
  }
`)

/** An account as the Users page lists it. */
export type UserRow = {
  /** Its public id. */
  id: string
  /** The person's email address. */
  email: string
  /** What they asked to be called. */
  name: string
  /** Roles granted here. */
  roles: string[]
  /** Roles the identity provider asserted at their last sign-in. */
  providerRoles: string[]
  /** Whether the account is disabled. */
  disabled: boolean
  /** When they last signed in, as an ISO time; empty if never. */
  lastSignInAt?: string | null
  /** When the account was made, as an ISO time. */
  createdAt: string
  /** Their attribute values, unchecked as they arrive. */
  answers?: unknown
}

const ROLES = [
  { key: 'editor', label: 'Editor' },
  { key: 'admin', label: 'Admin' },
] as const

/**
 * A sign-in time as a date in the given zone. The zone and locale are fixed, not the runtime's, so the server's rendering and the browser's agree
 * (otherwise a sign-in near midnight shows one date on the server and another in the browser, and React refuses to hydrate).
 */
const when = (iso: string | null | undefined, timeZone: string): string =>
  iso ? new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone }) : 'Never'

/** One admin-set value in a user's row: a list for a choice, a field that saves when it loses focus for a number. Empty clears it. */
function AdminValue({ spec, label, value, disabled, onSave }: { spec: AttributeSpec; label: string; value: string; disabled: boolean; onSave: (value: string) => void }) {
  const [text, setText] = useState(value)
  if (spec.kind === 'number') {
    return (
      <Input
        size="xs"
        w="20"
        type="number"
        step="any"
        min={spec.min}
        max={spec.max}
        aria-label={label}
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() !== value && onSave(text.trim())}
      />
    )
  }
  return (
    <NativeSelect.Root size="xs" w="36" disabled={disabled}>
      <NativeSelect.Field aria-label={label} value={value} onChange={(e) => onSave(e.target.value)}>
        <option value="">Not set</option>
        {Object.entries(spec.values).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </NativeSelect.Field>
      <NativeSelect.Indicator />
    </NativeSelect.Root>
  )
}

/** What the Users table needs. */
export type UsersAdminProps = {
  /** Every account, as the page loaded them. */
  users: UserRow[]
  /** The signed-in admin's own public id, so their own row shows what they can't change about themselves. */
  selfId: string
  /** The admin-set attributes, one column each. */
  attributes: Attributes
  /** The zone dates are shown in: the admin's own, or the site's when they have none. */
  timeZone: string
}

/**
 * The account list. Each role granted here is a checkbox; a role the identity provider grants shows as a badge instead, since it can only be
 * taken away there. The API refuses an admin removing their own admin role or disabling themselves; the boxes say so up front. Attributes that an admin sets
 * (see the Attributes page) get a column each.
 */
export function UsersAdmin({ users, selfId, attributes, timeZone }: UsersAdminProps) {
  const router = useRouter()
  const [update, { loading: updating }] = useMutation(UpdateAccessMutation)
  const [setValues, { loading: settingValues }] = useMutation(SetValuesMutation)
  const loading = updating || settingValues
  const saveValue = async (user: UserRow, key: string, value: string) => {
    setError(null)
    const result = await setValues({ variables: { userId: user.id, values: { [key]: value } } }).catch((e: Error) => ({ error: e }))
    if ('error' in result && result.error) setError(result.error.message)
    router.refresh()
  }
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
            {Object.entries(attributes).map(([k, spec]) => <Table.ColumnHeader key={k} title={spec.question}>{spec.name}</Table.ColumnHeader>)}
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
                {Object.entries(attributes).map(([k, spec]) => {
                  const value = (user.answers as Record<string, string> | null | undefined)?.[k] ?? ''
                  return (
                    <Table.Cell key={k}>
                      <AdminValue key={value} spec={spec} label={`${spec.name} for ${user.email}`} value={value} disabled={loading} onSave={(v) => saveValue(user, k, v)} />
                    </Table.Cell>
                  )
                })}
                <Table.Cell><Text fontSize="sm">{when(user.lastSignInAt, timeZone)}</Text></Table.Cell>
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

import { notFound } from 'next/navigation'
import { Flex, Heading, Text } from '@chakra-ui/react'
import { ensurePermission } from '@/lib/auth'
import { AdminShell } from '@/components/AdminShell'
import { UsersAdmin } from '@/components/UsersAdmin'
import { graphql } from '@/gql'
import { toAttributes } from '@/lib/attributes'
import { serverQuery } from '@/lib/server-api'

const UsersQuery = graphql(`
  query AdminUsers {
    viewer {
      id
      email
      permissions
      timeZone
      siteTimeZone
    }
    users {
      id
      email
      name
      roles
      providerRoles
      disabled
      lastSignInAt
      createdAt
      answers
    }
    attributes {
      ...AttributeFields
    }
  }
`)

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

/**
 * Admin page for accounts: who has signed in, which roles each holds, and whether the account may sign in at all.
 */
export default async function UsersPage() {
  await ensurePermission('users:manage', '/admin/users')
  const data = await serverQuery(UsersQuery).catch(() => null)
  if (!data?.viewer) notFound()

  return (
    <AdminShell email={data.viewer.email} current="Users">
      <Flex direction="column" gap="1" mb="6">
        <Heading as="h1" fontSize="3xl" fontWeight="bold">Users</Heading>
        <Text color="gray.700" maxW="720px">
          Everyone who has signed in. Editors can write and publish content; admins can also manage users. Roles from your identity provider are shown
          but can only be changed there. Disabling an account signs it out everywhere at once.
        </Text>
      </Flex>
      <UsersAdmin
        users={data.users}
        selfId={data.viewer.id}
        attributes={toAttributes(data.attributes.filter((a) => a.source === 'admin'))}
        timeZone={data.viewer.timeZone ?? data.viewer.siteTimeZone}
      />
    </AdminShell>
  )
}

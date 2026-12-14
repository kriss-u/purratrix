import { notFound } from 'next/navigation'
import { Flex, Heading, Text } from '@chakra-ui/react'
import { ensurePermission } from '@/lib/auth'
import { AdminShell } from '@/components/AdminShell'
import { AttributesAdmin } from '@/components/AttributesAdmin'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const AttributesQuery = graphql(`
  query AdminAttributes {
    viewer {
      email
      permissions
    }
    adminAttributes {
      id
      key
      name
      question
      noun
      kind
      min
      max
      placeholder
      source
      idpClaim
      state
      options {
        key
        label
        statement
        idpValue
      }
    }
  }
`)

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

/**
 * Admin page for the attributes steps can depend on (residency, a team, a cohort): what each one asks, its choices, and who sets it.
 */
export default async function AttributesPage() {
  await ensurePermission('content:write', '/admin/attributes')
  const data = await serverQuery(AttributesQuery).catch(() => null)
  if (!data?.viewer) notFound()

  return (
    <AdminShell email={data.viewer.email} current="Attributes">
      <Flex direction="column" gap="1" mb="6">
        <Heading as="h1" fontSize="3xl" fontWeight="bold">Attributes</Heading>
        <Text color="gray.700" maxW="720px">
          What a step can depend on, such as residency or a team. Each attribute is answered by the person, set by an admin on the Users page, or read from
          your identity provider at sign-in. A step for some people only names the choices it is for, and readers see the steps that do not apply to them faded.
          Keys cannot change once made, because roadmaps refer to them.
        </Text>
      </Flex>
      <AttributesAdmin attributes={data.adminAttributes} />
    </AdminShell>
  )
}

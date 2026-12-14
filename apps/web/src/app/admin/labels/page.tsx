import { notFound } from 'next/navigation'
import { Flex, Heading, Text } from '@chakra-ui/react'
import { labelsWith } from '@purratrix/graph-core'
import { ensurePermission } from '@/lib/auth'
import { AdminShell } from '@/components/AdminShell'
import { LabelsAdmin } from '@/components/LabelsAdmin'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const LabelsQuery = graphql(`
  query AdminLabels {
    viewer {
      email
      permissions
    }
    labels
  }
`)

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

/** Admin page for the words readers see that each organisation names in its own way. */
export default async function LabelsPage() {
  await ensurePermission('content:write', '/admin/labels')
  const data = await serverQuery(LabelsQuery).catch(() => null)
  if (!data?.viewer) notFound()
  return (
    <AdminShell email={data.viewer.email} current="Labels">
      <Flex direction="column" gap="1" mb="8">
        <Heading as="h1" fontSize="3xl" fontWeight="bold">Labels</Heading>
        <Text color="gray.700" maxW="720px">
          The words on the home page that depend on what your roadmaps are for. A university might say “Browse programs”, “College” and “Degree”; a company
          “Browse onboarding”, “Team” and “Role”.
        </Text>
      </Flex>
      <LabelsAdmin labels={labelsWith(data.labels as Record<string, unknown>)} />
    </AdminShell>
  )
}

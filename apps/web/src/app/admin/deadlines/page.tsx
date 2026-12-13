import { notFound } from 'next/navigation'
import { Flex, Heading, Text } from '@chakra-ui/react'
import { ensurePermission } from '@/lib/auth'
import { AdminShell } from '@/components/AdminShell'
import { DeadlinesAdmin, type DeadlineTypeRow } from '@/components/DeadlinesAdmin'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const DeadlinesQuery = graphql(`
  query AdminDeadlines {
    viewer {
      email
      permissions
    }
    degreeLevels {
      key
      name
      abbreviation
      state
      inUse
    }
    deadlineTypes {
      key
      name
      rules
      state
      inUse
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * Admin page for the kinds of deadline (priority, regular, ...) and when each falls in each season. A roadmap's term turns these into dates.
 */
export default async function DeadlinesPage() {
  await ensurePermission('content:write', '/admin/deadlines')
  const data = await serverQuery(DeadlinesQuery).catch(() => null)
  if (!data?.viewer) notFound()

  return (
    <AdminShell email={data.viewer.email} current="Deadlines">
      <Flex direction="column" gap="1" mb="6">
        <Heading as="h1" fontSize="3xl" fontWeight="bold">Deadlines</Heading>
        <Text color="gray.700" maxW="720px">
          The same deadlines come back every year, so set them once here, for each degree level (Bachelor&apos;s, Master&apos;s, PhD and so on). When a roadmap gets a term such as Fall 2027, its dates are worked out from the rules for its degree level, and an editor can still change a date for one roadmap or one step.
        </Text>
      </Flex>
      <DeadlinesAdmin types={data.deadlineTypes as DeadlineTypeRow[]} levels={data.degreeLevels} />
    </AdminShell>
  )
}

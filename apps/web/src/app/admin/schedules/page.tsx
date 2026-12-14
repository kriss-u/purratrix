import { notFound } from 'next/navigation'
import { Flex, Heading, Text } from '@chakra-ui/react'
import type { ScheduleRules } from '@purratrix/graph-core'
import { ensurePermission } from '@/lib/auth'
import { AdminShell } from '@/components/AdminShell'
import { SchedulesAdmin } from '@/components/SchedulesAdmin'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const SchedulesQuery = graphql(`
  query AdminSchedules {
    viewer {
      email
      permissions
    }
    schedules {
      id
      name
      description
      rules
      categories
      roadmaps
    }
    periods {
      key
      name
      description
      position
      state
      inUse
    }
    deadlineTypes {
      key
      name
      description
      position
      state
      inUse
    }
  }
`)

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

/**
 * Admin page for schedules (when each kind of deadline falls in each period), the periods and the kinds of deadline.
 */
export default async function SchedulesPage() {
  await ensurePermission('content:write', '/admin/schedules')
  const data = await serverQuery(SchedulesQuery).catch(() => null)
  if (!data?.viewer) notFound()
  return (
    <AdminShell email={data.viewer.email} current="Schedules">
      <Flex direction="column" gap="1" mb="8">
        <Heading as="h1" fontSize="3xl" fontWeight="bold">Schedules</Heading>
        <Text color="gray.700" maxW="760px">
          The same deadlines come back every year, so set them once here. A schedule says when each kind of deadline falls in each period. Choose a schedule for a
          category and everything under it follows it; when a roadmap gets a term such as Fall 2027, its dates are worked out from its schedule, and an editor can
          still change a date for one roadmap or one step.
        </Text>
      </Flex>
      <SchedulesAdmin schedules={data.schedules.map((s) => ({ ...s, rules: s.rules as ScheduleRules }))} periods={data.periods} types={data.deadlineTypes} />
    </AdminShell>
  )
}

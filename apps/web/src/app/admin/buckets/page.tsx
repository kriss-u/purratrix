import { notFound } from 'next/navigation'
import { Flex, Heading, Text } from '@chakra-ui/react'
import { ensurePermission } from '@/lib/auth'
import { AdminShell } from '@/components/AdminShell'
import { BucketsAdmin } from '@/components/BucketsAdmin'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const BucketsQuery = graphql(`
  query AdminBuckets {
    viewer {
      email
      permissions
    }
    buckets {
      id
      slug
      title
      state
      isPublished
      items
      inUse
    }
  }
`)

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

/**
 * Admin page for buckets: libraries of reusable items (steps, groups, routed notes) that roadmaps import and stay linked to.
 */
export default async function BucketsPage() {
  await ensurePermission('content:write', '/admin/buckets')
  const data = await serverQuery(BucketsQuery).catch(() => null)
  if (!data?.viewer) notFound()

  return (
    <AdminShell email={data.viewer.email} current="Buckets">
      <Flex direction="column" gap="1" mb="6">
        <Heading as="h1" fontSize="3xl" fontWeight="bold">Buckets</Heading>
        <Text color="gray.700" maxW="720px">
          A bucket holds steps, groups and routed notes that more than one roadmap needs, such as checks every applicant goes through. Mark the parts roadmaps can import as items. A roadmap keeps what it imports linked to the bucket, and can override any field of it.
        </Text>
      </Flex>
      <BucketsAdmin buckets={data.buckets} />
    </AdminShell>
  )
}

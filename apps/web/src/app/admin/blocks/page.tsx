import { Flex, Heading, Text } from '@chakra-ui/react'
import { redirect } from 'next/navigation'
import { AdminShell } from '@/components/AdminShell'
import { BlocksAdmin } from '@/components/BlocksAdmin'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const BlocksQuery = graphql(`
  query AdminBlocks {
    viewer {
      email
    }
    blocks {
      id
      slug
      title
      state
      isPublished
      inUse
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * Admin page for shared nodes: reusable groups of steps, such as graduate admission, that many roadmaps place and follow.
 */
export default async function BlocksPage() {
  const data = await serverQuery(BlocksQuery).catch(() => null)
  if (!data?.viewer) redirect('/admin/login')

  return (
    <AdminShell email={data.viewer.email} current="Shared nodes">
      <Flex direction="column" gap="1" mb="6">
        <Heading as="h1" fontSize="3xl" fontWeight="bold">Shared nodes</Heading>
        <Text color="gray.700" maxW="720px">
          A shared block is a group of steps written once and placed in many roadmaps. Roadmaps always show its newest published version, so fixing a rule here fixes it everywhere. Place one from the Shared blocks list in a roadmap&apos;s editor.
        </Text>
      </Flex>
      <BlocksAdmin blocks={data.blocks} />
    </AdminShell>
  )
}

import { Flex, Heading, Text } from '@chakra-ui/react'
import { redirect } from 'next/navigation'
import { AdminShell } from '@/components/AdminShell'
import { NodeTypesAdmin } from '@/components/NodeTypesAdmin'
import { graphql } from '@/gql'
import { buildRegistry } from '@/lib/registry'
import { serverQuery } from '@/lib/server-api'

const NodeTypesQuery = graphql(`
  query AdminNodeTypes {
    viewer {
      email
      role
    }
    registry {
      kind
      key
      spec
      state
      keyboardShortcut
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * Admin page for the kinds of step a roadmap is drawn with: their names, what they mean to a reader, which legend group they are listed in, and their colours.
 */
export default async function NodeTypesPage() {
  const data = await serverQuery(NodeTypesQuery).catch(() => null)
  if (data?.viewer?.role !== 'editor') redirect('/admin/login')

  return (
    <AdminShell email={data.viewer.email} current="Node types">
      <Flex direction="column" gap="1" mb="6">
        <Heading as="h1" fontSize="3xl" fontWeight="bold">Node types</Heading>
        <Text color="gray.700" maxW="720px">
          The kinds of step a roadmap is drawn with. Students see each one in the legend, under its group, with what it means, so keep the names and meanings in plain words. A change here shows on every roadmap.
        </Text>
      </Flex>
      <NodeTypesAdmin registry={buildRegistry(data.registry)} />
    </AdminShell>
  )
}

import { Box, Button, Flex, Heading, Table, Text } from '@chakra-ui/react'
import { termLabel, type TermT } from '@ecm/graph-core'
import NextLink from 'next/link'
import { redirect } from 'next/navigation'
import { AdminShell } from '@/components/AdminShell'
import { CloneRoadmapDialog } from '@/components/CloneRoadmapDialog'
import { NewRoadmapDialog } from '@/components/NewRoadmapDialog'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const AdminQuery = graphql(`
  query AdminRoadmaps {
    viewer {
      email
    }
    degreeLevels {
      key
      name
      state
    }
    programs {
      id
      name
      state
    }
    adminRoadmaps {
      id
      slug
      title
      programId
      program
      degreeLevel
      degree
      term
      isPublished
      needsReview
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * Admin roadmap list laid out like the hi-fi ADM-01 screen. Health and editing arrive with the editor.
 */
export default async function AdminPage() {
  const data = await serverQuery(AdminQuery).catch(() => null)
  if (!data?.viewer) redirect('/admin/login')

  return (
    <AdminShell email={data.viewer.email} current="Roadmaps">
        <Flex justify="space-between" align="center" mb="6">
          <Heading as="h1" fontSize="3xl" fontWeight="bold">Roadmaps</Heading>
          <Flex gap="3">
            <Button variant="outline" disabled>Import from template</Button>
            <NewRoadmapDialog levels={data.degreeLevels.filter((l) => l.state === 'active')} programs={data.programs.filter((p) => p.state === 'active')} />
          </Flex>
        </Flex>
        <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflow="hidden">
          <Table.Root size="lg">
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeader pl="6" fontWeight="medium" color="gray.700">Roadmap</Table.ColumnHeader>
                <Table.ColumnHeader fontWeight="medium" color="gray.700">Term</Table.ColumnHeader>
                <Table.ColumnHeader fontWeight="medium" color="gray.700">Status</Table.ColumnHeader>
                <Table.ColumnHeader fontWeight="medium" color="gray.700">Health</Table.ColumnHeader>
                <Table.ColumnHeader />
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {data.adminRoadmaps.map((r) => (
                <Table.Row key={r.id}>
                  <Table.Cell pl="6" fontWeight="semibold">{r.program}, {r.degree}</Table.Cell>
                  <Table.Cell fontSize="sm" color="gray.700">{r.term ? termLabel(r.term as TermT) : 'Not set'}</Table.Cell>
                  <Table.Cell>
                    <Text as="span" bg={r.isPublished ? 'black' : 'transparent'} color={r.isPublished ? 'white' : 'black'} borderWidth="1px" borderColor="black" borderRadius="sm" px="2" py="0.5" fontSize="sm">
                      {r.isPublished ? 'Published' : 'Draft'}
                    </Text>
                  </Table.Cell>
                  <Table.Cell fontSize="sm" color={r.needsReview ? 'orange.700' : 'gray.700'} fontWeight={r.needsReview ? 'medium' : undefined}>{r.needsReview ? 'Needs review' : 'Healthy'}</Table.Cell>
                  <Table.Cell textAlign="end" pr="6">
                    <Flex gap="3" justify="flex-end">
                      <Button asChild size="sm" variant="outline">
                        <NextLink href={`/admin/roadmaps/${r.id}`}>Edit</NextLink>
                      </Button>
                      <CloneRoadmapDialog
                        source={r}
                        levels={data.degreeLevels.filter((l) => l.state === 'active')}
                        programs={data.programs.filter((p) => p.state === 'active')}
                      />
                      {r.isPublished && (
                        <Button asChild size="sm" variant="ghost">
                          <NextLink href={`/programs/${r.slug}`}>View live</NextLink>
                        </Button>
                      )}
                    </Flex>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Root>
        </Box>
    </AdminShell>
  )
}

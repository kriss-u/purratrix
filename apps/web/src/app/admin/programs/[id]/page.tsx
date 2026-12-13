import { ensurePermission } from '@/lib/auth'
import { Badge, Box, Button, Flex, Heading, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { AdminShell } from '@/components/AdminShell'
import { NewRoadmapDialog } from '@/components/NewRoadmapDialog'
import { RoadmapsTable } from '@/components/RoadmapsTable'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const ProgramDetailQuery = graphql(`
  query AdminProgramDetail {
    viewer {
      email
      permissions
    }
    degreeLevels {
      key
      name
      abbreviation
      state
    }
    programs {
      id
      slug
      name
      abbreviation
      state
      inUse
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
 * Admin page for one program: its roadmaps, with their status and health, and the actions to open, copy or add one.
 */
export default async function ProgramDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await ensurePermission('content:write', '/admin/programs')
  const data = await serverQuery(ProgramDetailQuery).catch(() => null)
  if (!data?.viewer) notFound()
  const program = data.programs.find((p) => p.id === id)
  if (!program) notFound()

  const roadmaps = data.adminRoadmaps.filter((r) => r.programId === id)
  const published = roadmaps.filter((r) => r.isPublished).length
  const needsReview = roadmaps.filter((r) => r.needsReview).length
  const activeLevels = data.degreeLevels.filter((l) => l.state === 'active')
  const activePrograms = data.programs.filter((p) => p.state === 'active')

  return (
    <AdminShell email={data.viewer.email} current="Programs">
      <Box mb="4">
        <Button asChild size="sm" variant="ghost" ml="-3">
          <NextLink href="/admin/programs">← All programs</NextLink>
        </Button>
      </Box>
      <Flex justify="space-between" align="flex-start" gap="4" mb="6">
        <Box>
          <Flex align="center" gap="3">
            <Heading as="h1" fontSize="3xl" fontWeight="bold">{program.name}</Heading>
            {program.abbreviation && <Badge variant="outline">{program.abbreviation}</Badge>}
            {program.state !== 'active' && <Badge variant="outline">Archived</Badge>}
          </Flex>
          <Text color="gray.700" mt="1">
            {roadmaps.length} roadmap{roadmaps.length === 1 ? '' : 's'}, {published} published{needsReview > 0 ? `, ${needsReview} need${needsReview === 1 ? 's' : ''} review` : ''}.
          </Text>
        </Box>
        {program.state === 'active' && <NewRoadmapDialog levels={activeLevels} programs={activePrograms} />}
      </Flex>

      <RoadmapsTable roadmaps={roadmaps} levels={data.degreeLevels} programs={data.programs} showProgram={false} emptyText="This program has no roadmaps yet." />
    </AdminShell>
  )
}

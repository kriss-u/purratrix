import { notFound } from 'next/navigation'
import { Button, Flex, Heading } from '@chakra-ui/react'
import { ensurePermission } from '@/lib/auth'
import { AdminShell } from '@/components/AdminShell'
import { NewRoadmapDialog } from '@/components/NewRoadmapDialog'
import { RoadmapsTable } from '@/components/RoadmapsTable'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const AdminQuery = graphql(`
  query AdminRoadmaps {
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
      name
      abbreviation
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
  await ensurePermission('content:write', '/admin')
  const data = await serverQuery(AdminQuery).catch(() => null)
  if (!data?.viewer) notFound()

  return (
    <AdminShell email={data.viewer.email} current="Roadmaps">
        <Flex justify="space-between" align="center" mb="6">
          <Heading as="h1" fontSize="3xl" fontWeight="bold">Roadmaps</Heading>
          <Flex gap="3">
            <Button variant="outline" disabled>Import from template</Button>
            <NewRoadmapDialog levels={data.degreeLevels.filter((l) => l.state === 'active')} programs={data.programs.filter((p) => p.state === 'active')} />
          </Flex>
        </Flex>
        <RoadmapsTable roadmaps={data.adminRoadmaps} levels={data.degreeLevels} programs={data.programs} showProgram emptyText="No roadmaps yet. Create one to get started." />
    </AdminShell>
  )
}

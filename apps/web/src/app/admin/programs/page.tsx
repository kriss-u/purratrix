import { Flex, Heading, Text } from '@chakra-ui/react'
import { redirect } from 'next/navigation'
import { AdminShell } from '@/components/AdminShell'
import { ProgramsAdmin } from '@/components/ProgramsAdmin'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const ProgramsQuery = graphql(`
  query AdminPrograms {
    viewer {
      email
      role
    }
    programs {
      id
      slug
      name
      abbreviation
      college
      comingSoon
      state
      inUse
      publishedLevels
      comingSoonLevels
    }
    degreeLevels {
      key
      name
      state
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * Admin page for the list of programs. Roadmaps are created for a program from this list, so each name is spelled once.
 */
export default async function ProgramsPage() {
  const data = await serverQuery(ProgramsQuery).catch(() => null)
  if (data?.viewer?.role !== 'editor') redirect('/admin/login')

  return (
    <AdminShell email={data.viewer.email} current="Programs">
      <Flex direction="column" gap="1" mb="6">
        <Heading as="h1" fontSize="3xl" fontWeight="bold">Programs</Heading>
        <Text color="gray.700" maxW="720px">
          Every roadmap belongs to a program from this list, so a program&apos;s name is typed once and spelled the same everywhere. A program can have several roadmaps, one for each degree level.
        </Text>
      </Flex>
      <ProgramsAdmin programs={data.programs} degreeLevels={data.degreeLevels.filter((l) => l.state === 'active')} />
    </AdminShell>
  )
}

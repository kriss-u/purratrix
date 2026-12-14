import { notFound } from 'next/navigation'
import { Flex, Heading, Text } from '@chakra-ui/react'
import { ensurePermission } from '@/lib/auth'
import { AdminShell } from '@/components/AdminShell'
import { CategoriesAdmin } from '@/components/CategoriesAdmin'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const CategoriesQuery = graphql(`
  query AdminCategories {
    viewer {
      email
      permissions
    }
    categories {
      id
      parentId
      name
      abbreviation
      description
      comingSoon
      state
      depth
      path
      roadmaps
      totalRoadmaps
      published
      canHaveChildren
      ownSchedule
      schedule {
        id
        name
        inherited
        from
      }
    }
    schedules {
      id
      name
    }
  }
`)

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

/**
 * Admin page for the category tree readers browse: schools, departments, programs, levels, or whatever an organisation calls them.
 */
export default async function CategoriesPage() {
  await ensurePermission('content:write', '/admin/categories')
  const data = await serverQuery(CategoriesQuery).catch(() => null)
  if (!data?.viewer) notFound()

  return (
    <AdminShell email={data.viewer.email} current="Categories">
      <Flex direction="column" gap="1" mb="6">
        <Heading as="h1" fontSize="3xl" fontWeight="bold">Categories</Heading>
        <Text color="gray.700" maxW="720px">
          How readers find roadmaps: a tree up to four levels deep, such as a college, its programs, and each program&apos;s degree levels. Every roadmap is
          in one category. On the home page each category gets a card, and the categories with nothing inside them are the lines on their parent&apos;s card.
        </Text>
      </Flex>
      <CategoriesAdmin categories={data.categories} schedules={data.schedules} />
    </AdminShell>
  )
}

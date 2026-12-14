import { ensurePermission } from '@/lib/auth'
import { Badge, Box, Button, Flex, Heading, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { notFound } from 'next/navigation'
import { AdminShell } from '@/components/AdminShell'
import { NewRoadmapDialog } from '@/components/NewRoadmapDialog'
import { RoadmapsTable } from '@/components/RoadmapsTable'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const CategoryDetailQuery = graphql(`
  query AdminCategoryDetail {
    viewer {
      email
      permissions
    }
    periods {
      key
      name
      state
    }
    categories {
      id
      name
      abbreviation
      description
      state
      depth
      path
      schedule {
        name
        inherited
        from
      }
    }
    adminRoadmaps {
      id
      slug
      title
      categoryId
      categoryPath
      term
      isPublished
      needsReview
      access
    }
  }
`)

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

/**
 * Admin page for one category: the roadmaps in it and in the categories under it, with their status and health, and the actions to open, copy or
 * add one.
 */
export default async function CategoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await ensurePermission('content:write', '/admin/categories')
  const data = await serverQuery(CategoryDetailQuery).catch(() => null)
  if (!data?.viewer) notFound()
  const category = data.categories.find((c) => c.id === id)
  if (!category) notFound()
  // Sibling names are unique, so a path names one category, and a path that starts with this one's is in it or under it.
  const startsWith = (path: string[], prefix: string[]) => prefix.every((name, i) => path[i] === name)
  const roadmaps = data.adminRoadmaps.filter((r) => startsWith(r.categoryPath, category.path))
  // Archived itself, or under an archived category.
  const archived = data.categories.some((c) => c.state !== 'active' && startsWith(category.path, c.path))
  const published = roadmaps.filter((r) => r.isPublished).length
  const needsReview = roadmaps.filter((r) => r.needsReview).length

  return (
    <AdminShell email={data.viewer.email} current="Categories">
      <Box mb="4">
        <Button asChild size="sm" variant="ghost" ml="-3">
          <NextLink href="/admin/categories">← All categories</NextLink>
        </Button>
      </Box>
      <Flex justify="space-between" align="flex-start" gap="4" mb="6">
        <Box>
          <Flex align="center" gap="3">
            <Heading as="h1" fontSize="3xl" fontWeight="bold">{category.name}</Heading>
            {category.abbreviation && <Badge variant="outline">{category.abbreviation}</Badge>}
            {archived && <Badge variant="outline">Archived</Badge>}
          </Flex>
          {category.path.length > 1 && <Text color="gray.600" fontSize="sm">{category.path.slice(0, -1).join(' › ')}</Text>}
          {category.description && <Text mt="2" maxW="720px" whiteSpace="pre-line">{category.description}</Text>}
          <Text color="gray.700" mt="1">
            {category.schedule
              ? <>Schedule: <b>{category.schedule.name}</b>{category.schedule.inherited && category.schedule.from ? ` (from ${category.schedule.from})` : ''}. </>
              : 'No schedule, so roadmaps here get no default deadline dates. '}
            {roadmaps.length} roadmap{roadmaps.length === 1 ? '' : 's'}, {published} published{needsReview > 0 ? `, ${needsReview} need${needsReview === 1 ? 's' : ''} review` : ''}.
          </Text>
        </Box>
        {!archived && <NewRoadmapDialog periods={data.periods} categories={data.categories} initialCategory={category.id} />}
      </Flex>

      <RoadmapsTable roadmaps={roadmaps} periods={data.periods} categories={data.categories.filter((c) => startsWith(c.path, category.path))} within={category.path} emptyText="No roadmaps are in this category yet." />
    </AdminShell>
  )
}

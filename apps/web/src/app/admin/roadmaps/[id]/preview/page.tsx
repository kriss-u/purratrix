import { Badge, Box, Button, Flex, Text } from '@chakra-ui/react'
import { compileRoadmap } from '@ecm/graph-core'
import NextLink from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { RoadmapPageView } from '@/components/RoadmapPageView'
import { graphql } from '@/gql'
import { buildRegistry } from '@/lib/registry'
import { serverQuery } from '@/lib/server-api'

const PreviewQuery = graphql(`
  query PreviewDraft($id: ID!) {
    viewer {
      email
    }
    draft(roadmapId: $id) {
      roadmapId
      doc
      title
      program
      degree
      isPublished
    }
    registry {
      kind
      key
      state
      spec
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * Previews the current draft as a visitor would see it, without publishing. Visitors without a session go to sign in.
 */
export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await serverQuery(PreviewQuery, { id }).catch(() => null)
  if (!data?.viewer) redirect('/admin/login')
  if (!data.draft) notFound()
  const { draft } = data
  const registry = buildRegistry(data.registry)
  const { graph, issues } = compileRoadmap(draft.doc, new Set(Object.keys(registry.nodes)))
  const editorHref = `/admin/roadmaps/${id}`

  const bar = (
    <>
      <Flex h="56px" px="6" gap="3" align="center" borderBottomWidth="1px" borderColor="border.muted" bg="bg">
        <Button asChild size="sm" variant="ghost">
          <NextLink href={editorHref}>Roadmaps</NextLink>
        </Button>
        <Text fontSize="lg" fontWeight="semibold">{draft.program}, {draft.degree}</Text>
        <Badge variant="outline" colorPalette="gray">Draft</Badge>
        <Badge colorPalette="gray" variant="solid">Preview mode</Badge>
        <Box flex="1" />
        <Button asChild size="sm" variant="outline">
          <NextLink href={editorHref}>Back to editor</NextLink>
        </Button>
      </Flex>
      <Box px="6" py="4">
        <Flex align="center" gap="4" bg="bg.muted" borderWidth="1px" borderColor="border.muted" borderRadius="lg" pl="5" pr="4" py="4">
          <Text flex="1" fontWeight="medium">
            {draft.isPublished
              ? 'Preview of your draft as a guest. Visitors still see the published version until you publish.'
              : 'Preview of your draft as a guest. Nothing is published yet, so visitors cannot see this roadmap.'}
            {issues.length > 0 && ` ${issues.length} problem${issues.length === 1 ? '' : 's'} to fix before publishing.`}
          </Text>
          <Button asChild size="sm" variant="outline">
            <NextLink href={editorHref}>Back to editor</NextLink>
          </Button>
        </Flex>
      </Box>
    </>
  )

  return <RoadmapPageView top={bar} roadmap={{ title: draft.title, program: draft.program, degree: draft.degree, graph }} registry={registry} />
}

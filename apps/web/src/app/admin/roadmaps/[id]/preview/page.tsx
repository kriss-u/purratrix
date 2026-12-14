import { ensurePermission } from '@/lib/auth'
import { Badge, Box, Button, Flex, Text } from '@chakra-ui/react'
import { compileRoadmap, parseRoadmapDoc, type BucketInput } from '@purratrix/graph-core'
import NextLink from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { PreviewLive } from '@/components/PreviewLive'
import { RoadmapPageView } from '@/components/RoadmapPageView'
import { graphql } from '@/gql'
import { toAttributes } from '@/lib/attributes'
import { placeLabel } from '@/lib/categories'
import { buildRegistry } from '@/lib/registry'
import { serverQuery } from '@/lib/server-api'

const PreviewQuery = graphql(`
  query PreviewDraft($id: PublicID!) {
    viewer {
      email
      permissions
    }
    draft(roadmapId: $id) {
      roadmapId
      versionId
      doc
      title
      categoryPath
      termDates
      isPublished
    }
    publishedBuckets {
      id
      title
      doc
    }
    attributes {
      ...AttributeFields
    }
    registry {
      kind
      key
      state
      spec
      keyboardShortcut
    }
  }
`)

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

/**
 * Previews the current draft as a visitor would see it, without publishing. Visitors without a session go to sign in.
 */
export default async function PreviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  const { id } = await params
  const { v } = await searchParams
  await ensurePermission('content:write', '/admin')
  const data = await serverQuery(PreviewQuery, { id }).catch(() => null)
  if (!data?.viewer) notFound()
  if (!data.draft) notFound()
  const { draft } = data
  // Links carry the draft's id, so a link to an older draft (one since published) says so instead of showing something else.
  if (!v) redirect(`/admin/roadmaps/${id}/preview?v=${draft.versionId}`)
  if (v !== draft.versionId) {
    return (
      <Flex direction="column" align="center" justify="center" minH="100vh" gap="4" p="6" textAlign="center">
        <Text fontSize="lg" fontWeight="semibold">This preview link is out of date</Text>
        <Text color="fg.muted">That draft has since been published or replaced.</Text>
        <Button asChild>
          <NextLink href={`/admin/roadmaps/${id}/preview?v=${draft.versionId}`}>Open the current draft preview</NextLink>
        </Button>
      </Flex>
    )
  }
  const registry = buildRegistry(data.registry, toAttributes(data.attributes))
  // Steps linked to a bucket read their master from the bucket's newest published version.
  const buckets = new Map(data.publishedBuckets.map((b) => [b.id, { id: b.id, title: b.title, doc: parseRoadmapDoc(b.doc) } as BucketInput]))
  const { graph, issues } = compileRoadmap(draft.doc, { knownTypes: new Set(Object.keys(registry.nodes)), termDates: (draft.termDates as Record<string, string>) ?? {}, buckets, attributes: registry.attributes })
  const editorHref = `/admin/roadmaps/${id}`

  const bar = (
    <>
      <PreviewLive roadmapId={id} />
      <Flex h="56px" px="6" gap="3" align="center" borderBottomWidth="1px" borderColor="border.muted" bg="bg">
        <Button asChild size="sm" variant="ghost">
          <NextLink href={editorHref}>Roadmaps</NextLink>
        </Button>
        <Text fontSize="lg" fontWeight="semibold">{placeLabel(draft.categoryPath)}</Text>
        <Badge variant="outline" colorPalette="gray">Draft</Badge>
        <Badge colorPalette="gray" variant="solid">Preview mode</Badge>
        {issues.length > 0 && (
          // Click the badge to see each problem. The editor's publish check lists the same ones with a way to fix them.
          <Box as="details" position="relative">
            <Box as="summary" cursor="pointer" listStyleType="none" css={{ '&::-webkit-details-marker': { display: 'none' } }}>
              <Badge colorPalette="red" variant="subtle">
                {issues.length} problem{issues.length === 1 ? '' : 's'} to fix
              </Badge>
            </Box>
            <Box position="absolute" top="100%" left="0" mt="2" zIndex="10" w="420px" maxW="80vw" p="3" bg="bg" borderWidth="1px" borderColor="border.muted" borderRadius="md" shadow="md">
              <Text fontSize="sm" fontWeight="semibold" mb="2">What needs fixing</Text>
              <Box as="ul" fontSize="sm" pl="4" css={{ listStyle: 'disc' }}>
                {issues.map((i, n) => {
                  const step = i.nodeId ? graph.nodes.find((x) => x.id === i.nodeId)?.title : undefined
                  return (
                    <li key={n}>
                      {step ? <strong>{step}: </strong> : null}
                      {i.message}
                    </li>
                  )
                })}
              </Box>
              <Text fontSize="xs" color="fg.muted" mt="2">Open the editor to fix them before publishing.</Text>
            </Box>
          </Box>
        )}
        <Box flex="1" />
        <Button asChild size="sm" variant="outline">
          <NextLink href={editorHref}>Back to editor</NextLink>
        </Button>
      </Flex>
    </>
  )

  return <RoadmapPageView preview top={bar} roadmap={{ title: draft.title, categoryPath: draft.categoryPath, graph }} registry={registry} />
}

import { Badge, Box, Button, Container, Flex, Heading, Text } from '@chakra-ui/react'
import type { CompiledGraph } from '@ecm/graph-core'
import { notFound } from 'next/navigation'
import { Legend } from '@/components/Legend'
import { RoadmapViewer } from '@/components/RoadmapViewer'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { graphql } from '@/gql'
import { buildRegistry } from '@/lib/registry'
import { serverQuery } from '@/lib/server-api'

const RoadmapQuery = graphql(`
  query PublicRoadmap($slug: String!) {
    roadmap(slug: $slug) {
      id
      slug
      title
      program
      degree
      graph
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

const KEEP_OPACITY = { '&[aria-disabled=true]': { opacity: 1 } }

const DEGREES = ["Bachelor's (freshman)", "Master's", "Online Master's", 'PhD']

/**
 * Public roadmap page: header, degree tabs, key dates, legend and the SVG graph with a step drawer.
 */
export default async function RoadmapPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { roadmap, registry } = await serverQuery(RoadmapQuery, { slug })
  if (!roadmap) notFound()
  const graph = roadmap.graph as CompiledGraph
  const reg = buildRegistry(registry)
  const dates = graph.nodes
    .filter((n) => n.deadline)
    .map((n) => ({ id: n.id, label: n.deadline!.label, title: n.title, date: n.deadline!.date }))
    .sort((a, b) => a.date.localeCompare(b.date))

  return (
    <>
      <SiteHeader />
      <Container maxW="1280px" px="0">
        <Text fontSize="sm" color="gray.600" mt="6">
          Programs / {roadmap.program} / {roadmap.degree.split(' ')[0]}
        </Text>
        <Flex justify="space-between" align="center" mt="3">
          <Heading as="h1" fontSize="3xl" fontWeight="bold" letterSpacing="-0.01em">
            {roadmap.title}
          </Heading>
        </Flex>

        <Flex mt="5" justify="space-between" align="center" wrap="wrap" gap="3">
          <Flex gap="3" wrap="wrap" role="tablist" aria-label="Degree">
            {DEGREES.map((d) => {
              const active = d === roadmap.degree
              return (
                <Button
                  key={d}
                  size="sm"
                  role="tab"
                  aria-selected={active}
                  aria-disabled={!active}
                  title={active ? undefined : 'Coming soon'}
                  bg={active ? 'black' : 'white'}
                  color={active ? 'white' : 'black'}
                  borderWidth="1px"
                  borderColor={active ? 'black' : 'gray.300'}
                  cursor={active ? 'default' : 'not-allowed'}
                  css={KEEP_OPACITY}
                >
                  {d}
                </Button>
              )
            })}
          </Flex>
          <Flex gap="2" align="center" fontSize="sm">
            <Text mr="1">View:</Text>
            <Button size="sm" bg="black" color="white">Graph</Button>
            <Button size="sm" variant="outline" aria-disabled title="Coming soon" cursor="not-allowed" css={KEEP_OPACITY}>Timeline</Button>
            <Button size="sm" variant="outline" aria-disabled title="Coming soon" cursor="not-allowed" css={KEEP_OPACITY}>Checklist</Button>
          </Flex>
        </Flex>

        <Flex mt="6" gap="6" align="flex-start" direction={{ base: 'column', lg: 'row' }}>
          <Box w={{ base: 'full', lg: '240px' }} flexShrink={0}>
            <Box borderWidth="1px" borderColor="gray.100" borderRadius="lg" boxShadow="sm" p="5">
              <Text fontWeight="semibold" mb="3">Key dates</Text>
              {dates.map((d) => (
                <Box key={d.id} mb="3">
                  <Text fontWeight="semibold">{d.label}</Text>
                  <Text fontSize="sm" color="gray.600">{d.title}</Text>
                </Box>
              ))}
              {dates.length === 0 && <Text fontSize="sm" color="gray.600">No dates yet.</Text>}
            </Box>
            <Box borderWidth="1px" borderColor="gray.100" borderRadius="lg" boxShadow="sm" p="5" mt="4">
              <Flex align="center" gap="2" mb="2">
                <Text fontWeight="semibold">Make it yours</Text>
                <Badge variant="outline" size="sm">v2</Badge>
              </Flex>
              <Text fontSize="sm" color="gray.600" mb="4">Answer 3 questions to hide steps that do not apply to you.</Text>
              <Button w="full" size="sm" bg="black" color="white" disabled>Personalize</Button>
            </Box>
          </Box>

          <Box flex="1" minW="0" bg="#EFF6FF" borderRadius="xl" p="6">
            <Legend registry={reg} />
            <Heading as="h2" fontSize="2xl" fontWeight="bold" mt="8" mb="4">
              {roadmap.degree}
            </Heading>
            <RoadmapViewer graph={graph} registry={reg} />
          </Box>
        </Flex>
      </Container>
      <SiteFooter />
    </>
  )
}

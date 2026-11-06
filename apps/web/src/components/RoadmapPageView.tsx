import { Box, Container, Flex, Heading, Text } from '@chakra-ui/react'
import type { CompiledGraph, Registry } from '@ecm/graph-core'
import type { ReactNode } from 'react'
import { RoadmapGraphPanel } from '@/components/RoadmapGraphPanel'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'

export type RoadmapView = { title: string; program: string; degree: string; graph: CompiledGraph }

/**
 * The reader-facing roadmap page: header, legend and the SVG graph with a step drawer.
 * The public page and the admin draft preview both render this, so the preview matches what visitors will see.
 */
export function RoadmapPageView({ roadmap, registry: reg, top }: { roadmap: RoadmapView; registry: Registry; top?: ReactNode }) {
  const graph = roadmap.graph
  return (
    <Flex direction="column" minH="100vh">
      {top}
      <SiteHeader />
      <Container maxW="1280px" px="0" flex="1">
        <Text fontSize="sm" color="gray.600" mt="6">
          Programs / {roadmap.program} / {roadmap.degree.split(' ')[0]}
        </Text>
        <Flex justify="space-between" align="center" mt="3">
          <Heading as="h1" fontSize="3xl" fontWeight="bold" letterSpacing="-0.01em">
            {roadmap.title}
          </Heading>
        </Flex>

        <Box mt="4">
          <RoadmapGraphPanel graph={graph} registry={reg} title={`${roadmap.program} ${roadmap.degree}`} />
        </Box>
      </Container>
      <SiteFooter />
    </Flex>
  )
}

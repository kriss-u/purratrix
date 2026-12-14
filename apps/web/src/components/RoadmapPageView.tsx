import { Box, Flex, Heading, Text } from '@chakra-ui/react'
import type { CompiledGraph, Registry } from '@purratrix/graph-core'
import type { ReactNode } from 'react'
import { PersonalizedRoadmap, type PersonalCopy, type PersonalViewer } from '@/components/PersonalizedRoadmap'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { placeLabel } from '@/lib/categories'

/** A published roadmap as the page shows it. */
export type RoadmapView = {
  /** Its public id; absent in the editor's preview. */
  id?: string
  /** The reader's own copy, when they have one. */
  personal?: PersonalCopy | null
  /** Its title. */
  title: string
  /** Where it is listed, top of the tree first. */
  categoryPath: string[]
  /** The compiled roadmap. */
  graph: CompiledGraph
}

/**
 * The reader-facing roadmap page: header, legend and the SVG graph with a step drawer.
 * The public page and the admin draft preview both render this, so the preview matches what visitors will see. In `preview` the editor can try answers
 * to check who each step is for; they are never saved.
 */
export function RoadmapPageView({ roadmap, registry: reg, top, viewer = null, preview = false }: { roadmap: RoadmapView; registry: Registry; top?: ReactNode; viewer?: PersonalViewer; preview?: boolean }) {
  const graph = roadmap.graph
  return (
    <Flex direction="column" minH="100dvh">
      {top}
      <SiteHeader wide />
      <Flex as="main" direction="column" flex="1" minH="0">
        <PersonalizedRoadmap
          graph={graph}
          registry={reg}
          title={placeLabel(roadmap.categoryPath, ' ')}
          viewer={viewer}
          preview={preview}
          roadmapId={roadmap.id}
          personal={roadmap.personal ?? null}
          heading={
            <Flex align="baseline" gap="4" wrap="wrap">
          <Heading as="h1" fontSize="xl" fontWeight="bold" letterSpacing="-0.01em">
            {roadmap.title}
          </Heading>
          <Text fontSize="sm" color="gray.600">
            {placeLabel(roadmap.categoryPath, ' / ')}
          </Text>
        </Flex>
          }
        />
      </Flex>
      <SiteFooter wide />
    </Flex>
  )
}

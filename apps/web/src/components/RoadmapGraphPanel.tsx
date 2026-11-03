import { Box, Flex, Text } from '@chakra-ui/react'
import type { CompiledGraph, Registry } from '@ecm/graph-core'
import { Legend } from '@/components/Legend'
import { RoadmapViewer } from '@/components/RoadmapViewer'

const HEIGHT = 'min(75vh, 900px)'

/**
 * The graph and its legend as one piece. They share a single rounded container: the map fills all of it except a strip on the right, which holds
 * the legend. The map is panned and zoomed only within its own area, so its fit leaves the legend's strip out and nothing can slide under the legend,
 * and the legend stays the same size however far the map is zoomed. On a narrow screen the strip becomes a section under the map.
 */
export function RoadmapGraphPanel({ graph, registry, height = HEIGHT }: { graph: CompiledGraph; registry: Registry; height?: string }) {
  return (
    <Flex direction={{ base: 'column', lg: 'row' }} borderRadius="xl" overflow="hidden" borderWidth="1px" borderColor="border.muted" bg="white" minW="0">
      <Box flex="1" minW="0">
        <RoadmapViewer graph={graph} registry={registry} height={height} />
      </Box>
      <Box w={{ base: 'full', lg: '280px' }} flexShrink={0} borderTopWidth={{ base: '1px', lg: '0' }} borderLeftWidth={{ base: '0', lg: '1px' }} borderColor="border.muted" h={{ lg: height }} overflowY={{ lg: 'auto' }} p="4">
        <Text fontWeight="semibold" mb="3">Legend</Text>
        <Legend registry={registry} bare />
      </Box>
    </Flex>
  )
}

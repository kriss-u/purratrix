import type { CompiledGraph } from '@ecm/graph-core'
import { notFound } from 'next/navigation'
import { RoadmapPageView } from '@/components/RoadmapPageView'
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

/**
 * Public roadmap page. Shows the last published version.
 */
export default async function RoadmapPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { roadmap, registry } = await serverQuery(RoadmapQuery, { slug })
  if (!roadmap) notFound()
  return <RoadmapPageView roadmap={{ ...roadmap, graph: roadmap.graph as CompiledGraph }} registry={buildRegistry(registry)} />
}

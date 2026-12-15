import type { Answers, AttributeSource, CompiledGraph } from '@purratrix/graph-core'
import { notFound } from 'next/navigation'
import { RoadmapPageView } from '@/components/RoadmapPageView'
import { graphql } from '@/gql'
import { toAttributes } from '@/lib/attributes'
import { buildRegistry } from '@/lib/registry'
import { serverQuery } from '@/lib/server-api'

const RoadmapQuery = graphql(`
  query PublicRoadmap($slug: String!) {
    roadmap(slug: $slug) {
      id
      slug
      title
      categoryPath
      graph
      personal {
        hideInapplicable
        progress
        startedOn
        doneOn
        remind
      }
    }
    viewer {
      answers
      answerSources
    }
    remindersAvailable
    attributes {
      ...AttributeFields
    }
    registry {
      kind
      key
      state
      spec
    }
  }
`)

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

/**
 * Public roadmap page. Shows the last published version.
 */
export default async function RoadmapPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { roadmap, registry, attributes, viewer, remindersAvailable } = await serverQuery(RoadmapQuery, { slug })
  if (!roadmap) notFound()
  return <RoadmapPageView roadmap={{ ...roadmap, graph: roadmap.graph as CompiledGraph }} registry={buildRegistry(registry, toAttributes(attributes))} viewer={viewer ? { answers: viewer.answers as Answers, sources: viewer.answerSources as Record<string, AttributeSource>, remindersAvailable } : null} />
}

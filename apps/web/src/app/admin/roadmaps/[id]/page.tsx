import type { TermT } from '@ecm/graph-core'
import { notFound, redirect } from 'next/navigation'
import { EditorLoader } from '@/components/editor/EditorLoader'
import { graphql } from '@/gql'
import { buildRegistry } from '@/lib/registry'
import { serverQuery } from '@/lib/server-api'

const EditorQuery = graphql(`
  query EditorDraft($id: ID!) {
    viewer {
      email
    }
    draft(roadmapId: $id) {
      roadmapId
      versionId
      rev
      doc
      title
      program
      degree
      degreeLevel
      term
      termDates
      deadlinesLocked
      isPublished
    }
    adminRoadmaps {
      id
      slug
    }
    publishedBuckets {
      id
      title
      doc
    }
    publishedBlocks {
      id
      title
      doc
      entryNodeId
      exitNodeId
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
 * Loads a roadmap's draft and the registry for the editor. Visitors without a session go to sign in.
 */
export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await serverQuery(EditorQuery, { id }).catch(() => null)
  if (!data) redirect('/admin/login')
  if (!data.viewer) redirect('/admin/login')
  const roadmap = data.adminRoadmaps.find((r) => r.id === id)
  if (!roadmap) notFound()
  return (
    <EditorLoader
      roadmapId={data.draft.roadmapId}
      versionId={data.draft.versionId}
      rev={data.draft.rev}
      doc={data.draft.doc}
      title={data.draft.title}
      program={data.draft.program}
      degree={data.draft.degree}
      slug={roadmap.slug}
      isPublished={data.draft.isPublished}
      degreeLevel={data.draft.degreeLevel ?? null}
      term={(data.draft.term as TermT | null) ?? null}
      termDates={(data.draft.termDates as Record<string, string>) ?? {}}
      deadlinesLocked={data.draft.deadlinesLocked}
      registry={buildRegistry(data.registry)}
      library={data.publishedBlocks}
      buckets={data.publishedBuckets}
    />
  )
}

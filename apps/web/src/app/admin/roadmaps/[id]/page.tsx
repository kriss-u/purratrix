import { ensurePermission } from '@/lib/auth'
import type { TermT } from '@purratrix/graph-core'
import { notFound, redirect } from 'next/navigation'
import { EditorLoader } from '@/components/editor/EditorLoader'
import { graphql } from '@/gql'
import { toAttributes } from '@/lib/attributes'
import { buildRegistry } from '@/lib/registry'
import { serverQuery } from '@/lib/server-api'

const EditorQuery = graphql(`
  query EditorDraft($id: PublicID!) {
    viewer {
      email
      permissions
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

export const dynamic = 'force-dynamic'

/**
 * Loads a roadmap's draft and the registry for the editor. Visitors without a session go to sign in.
 */
export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await ensurePermission('content:write', '/admin')
  const data = await serverQuery(EditorQuery, { id }).catch(() => null)
  if (!data?.viewer) notFound()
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
      registry={buildRegistry(data.registry, toAttributes(data.attributes))}
      buckets={data.publishedBuckets}
    />
  )
}

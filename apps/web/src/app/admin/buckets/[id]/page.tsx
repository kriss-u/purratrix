import { ensurePermission } from '@/lib/auth'
import { notFound, redirect } from 'next/navigation'
import { EditorLoader } from '@/components/editor/EditorLoader'
import { graphql } from '@/gql'
import { toAttributes } from '@/lib/attributes'
import { buildRegistry } from '@/lib/registry'
import { serverQuery } from '@/lib/server-api'

const BucketEditorQuery = graphql(`
  query EditorBucket($id: PublicID!) {
    viewer {
      email
      permissions
    }
    bucketDraft(bucketId: $id) {
      bucketId
      versionId
      rev
      doc
      title
      isPublished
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
 * Loads a bucket's draft for the editor. The canvas is the roadmap editor, set up for a bucket.
 */
export default async function BucketEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await ensurePermission('content:write', '/admin/buckets')
  const data = await serverQuery(BucketEditorQuery, { id }).catch(() => null)
  if (!data?.viewer) notFound()
  if (!data.bucketDraft) notFound()
  const draft = data.bucketDraft
  return (
    <EditorLoader
      roadmapId=""
      bucket={{ id: draft.bucketId, title: draft.title }}
      versionId={draft.versionId}
      rev={draft.rev}
      doc={draft.doc}
      title={draft.title}
      categoryPath={[]}
      slug=""
      isPublished={draft.isPublished}
      schedule={null}
      ownScheduleId={null}
      term={null}
      termDates={{}}
      deadlinesLocked={false}
      registry={buildRegistry(data.registry, toAttributes(data.attributes))}
    />
  )
}

import { notFound, redirect } from 'next/navigation'
import { EditorLoader } from '@/components/editor/EditorLoader'
import { graphql } from '@/gql'
import { buildRegistry } from '@/lib/registry'
import { serverQuery } from '@/lib/server-api'

const BlockEditorQuery = graphql(`
  query EditorBlock($id: ID!) {
    viewer {
      email
    }
    blockDraft(blockId: $id) {
      blockId
      versionId
      rev
      doc
      title
      isPublished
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
 * Loads a shared block's draft for the editor. The canvas is the roadmap editor, set up for a block.
 */
export default async function BlockEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await serverQuery(BlockEditorQuery, { id }).catch(() => null)
  if (!data?.viewer) redirect('/admin/login')
  if (!data.blockDraft) notFound()
  const draft = data.blockDraft
  return (
    <EditorLoader
      roadmapId=""
      block={{ id: draft.blockId, title: draft.title }}
      versionId={draft.versionId}
      rev={draft.rev}
      doc={draft.doc}
      title={draft.title}
      program=""
      degree=""
      slug=""
      isPublished={draft.isPublished}
      degreeLevel={null}
      term={null}
      termDates={{}}
      deadlinesLocked={false}
      registry={buildRegistry(data.registry)}
    />
  )
}

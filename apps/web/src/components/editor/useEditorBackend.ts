'use client'

import { useMutation } from '@apollo/client/react'
import type { CompileIssue, RoadmapDocT } from '@purratrix/graph-core'
import { useMemo } from 'react'
import { graphql } from '@/gql'
import { previewChannel } from '../PreviewLive'

const SaveDraftMutation = graphql(`
  mutation SaveDraft($roadmapId: PublicID!, $doc: JSON!, $baseRev: Int!) {
    saveDraft(roadmapId: $roadmapId, doc: $doc, baseRev: $baseRev) {
      rev
      issues
    }
  }
`)

const DiscardMutation = graphql(`
  mutation DiscardDraft($roadmapId: PublicID!) {
    discardDraft(roadmapId: $roadmapId) {
      rev
    }
  }
`)

const PublishMutation = graphql(`
  mutation PublishRoadmap($roadmapId: PublicID!, $confirmHeldBack: Boolean) {
    publishRoadmap(roadmapId: $roadmapId, confirmHeldBack: $confirmHeldBack) {
      ok
      needsConfirm
      issues
      heldBack
      draft {
        rev
        versionId
      }
    }
  }
`)

const SaveBucketDraftMutation = graphql(`
  mutation SaveBucketDraft($bucketId: PublicID!, $doc: JSON!, $baseRev: Int!) {
    saveBucketDraft(bucketId: $bucketId, doc: $doc, baseRev: $baseRev) {
      rev
      problems
    }
  }
`)

const RenameBucketMutation = graphql(`
  mutation RenameBucketFromEditor($bucketId: PublicID!, $title: String!) {
    renameBucket(bucketId: $bucketId, title: $title)
  }
`)

const PublishBucketMutation = graphql(`
  mutation PublishBucket($bucketId: PublicID!) {
    publishBucket(bucketId: $bucketId) {
      ok
      problems
      blockedRoadmaps
      draft {
        rev
        versionId
      }
    }
  }
`)

/**
 * What publishing came to. After a successful publish the draft that was open is the published version, so editing carries on in a new draft: `draft` is its
 * revision and id, which the editor has to use for its next save.
 */
export type PublishOutcome = { ok: boolean; needsConfirm: boolean; heldBack: string[]; message: string; draft?: { rev: number; versionId: string } }

/**
 * What the editor needs from whatever it edits. A roadmap and a bucket are both a document with a draft that is saved and then published,
 * so the canvas is the same; only these calls differ.
 */
export type EditorBackend = {
  mode: 'roadmap' | 'bucket'
  /** Saves the draft if `baseRev` is current. Throws when someone else changed it. */
  save: (doc: RoadmapDocT, baseRev: number) => Promise<{ rev: number; issues: CompileIssue[] }>
  publish: (confirmHeldBack: boolean) => Promise<PublishOutcome | null>
  /** Buckets only: changes the bucket's name. Takes effect at once, without publishing. */
  rename?: (title: string) => Promise<void>
  /** Roadmaps only: throws the draft away and goes back to the published version. */
  discard?: () => Promise<{ rev: number } | null>
  publishing: boolean
  discarding: boolean
}

/**
 * Builds the backend for the thing being edited: a roadmap, or a bucket when `bucketId` is given.
 */
export function useEditorBackend(roadmapId: string, bucketId: string | undefined): EditorBackend {
  const [saveRoadmap] = useMutation(SaveDraftMutation)
  const [publishRoadmap, publishRoadmapState] = useMutation(PublishMutation)
  const [discardRoadmap, discardState] = useMutation(DiscardMutation)
  const [saveBucket] = useMutation(SaveBucketDraftMutation)
  const [publishBucket, publishBucketState] = useMutation(PublishBucketMutation)
  const [renameBucket] = useMutation(RenameBucketMutation)

  return useMemo<EditorBackend>(() => {
    if (bucketId) {
      return {
        mode: 'bucket',
        publishing: publishBucketState.loading,
        discarding: false,
        rename: async (title) => {
          await renameBucket({ variables: { bucketId, title } })
        },
        save: async (doc, baseRev) => {
          const result = await saveBucket({ variables: { bucketId, doc, baseRev } })
          const data = result.data?.saveBucketDraft
          if (!data) throw new Error('Could not save')
          return { rev: data.rev, issues: data.problems.map((message) => ({ kind: 'bucket_problem', message })) }
        },
        publish: async () => {
          const result = await publishBucket({ variables: { bucketId } }).catch(() => null)
          const data = result?.data?.publishBucket
          if (!data) return null
          const message = data.blockedRoadmaps.length
            ? `Not published. ${data.blockedRoadmaps.length} published roadmap${data.blockedRoadmaps.length === 1 ? '' : 's'} would stop working.`
            : `Not published. ${data.problems.join(' ')}`
          return { ok: data.ok, needsConfirm: false, heldBack: [], message, draft: data.draft ?? undefined }
        },
      }
    }
    return {
      mode: 'roadmap',
      publishing: publishRoadmapState.loading,
      discarding: discardState.loading,
      save: async (doc, baseRev) => {
        const result = await saveRoadmap({ variables: { roadmapId, doc, baseRev } })
        const data = result.data?.saveDraft
        if (!data) throw new Error('Could not save')
        // Tell any open draft preview tab that there is something new to show.
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel(previewChannel(roadmapId))
          channel.postMessage({ rev: data.rev })
          channel.close()
        }
        return { rev: data.rev, issues: data.issues as CompileIssue[] }
      },
      publish: async (confirmHeldBack) => {
        const result = await publishRoadmap({ variables: { roadmapId, confirmHeldBack } }).catch(() => null)
        const data = result?.data?.publishRoadmap
        if (!data) return null
        return {
          ok: data.ok,
          needsConfirm: data.needsConfirm,
          heldBack: data.heldBack,
          message: `Not published. ${(data.issues as CompileIssue[]).map((i) => i.message).join('. ')}`,
          draft: data.draft ?? undefined,
        }
      },
      discard: async () => {
        const result = await discardRoadmap({ variables: { roadmapId } })
        const data = result.data?.discardDraft
        if (data && typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel(previewChannel(roadmapId))
          channel.postMessage({ rev: data.rev })
          channel.close()
        }
        return data ?? null
      },
    }
  }, [roadmapId, bucketId, saveBucket, publishBucket, publishBucketState.loading, renameBucket, saveRoadmap, publishRoadmap, publishRoadmapState.loading, discardRoadmap, discardState.loading])
}

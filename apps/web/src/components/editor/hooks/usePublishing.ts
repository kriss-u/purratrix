import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { useCallback, useRef, useState } from 'react'
import type { Banner, EditorProps } from '../editorTypes'
import type { TermState } from '../RegistryContext'
import type { EditorBackend } from '../useEditorBackend'

/** What `usePublishing` needs from the editor. */
export type PublishingArgs = {
  /** What the editor opened with. */
  props: EditorProps
  /** Whether a bucket is being edited. */
  isBucket: boolean
  /** The calls that save, publish and discard. */
  backend: EditorBackend
  /** Saves pending changes now. */
  save: () => Promise<void>
  /** The draft's current revision, which publishing moves to the new draft's. */
  revRef: MutableRefObject<number>
  /** The chain of saves in flight, to wait for before publishing or discarding. */
  queue: MutableRefObject<Promise<void>>
  /** Set while discarding, so autosave holds off. */
  discarding: MutableRefObject<boolean>
  /** Updates the term state: publishing locks the dates. */
  setTermState: Dispatch<SetStateAction<TermState>>
}

/** What `usePublishing` gives the editor. */
export type Publishing = {
  /** The message across the top, if any. */
  banner: Banner | null
  /** Shows or clears it. */
  setBanner: Dispatch<SetStateAction<Banner | null>>
  /** The ids of steps off the route waiting for confirmation, if any. */
  confirm: string[] | null
  /** Opens or closes that confirmation. */
  setConfirm: Dispatch<SetStateAction<string[] | null>>
  /** Whether a version is published. */
  published: boolean
  /** Whether the "Discard draft" confirmation is open. */
  confirmDiscard: boolean
  /** Opens or closes it. */
  setConfirmDiscard: Dispatch<SetStateAction<boolean>>
  /** Throws the draft away and reloads from the published version. */
  discardDraft: () => Promise<void>
  /** Saves pending changes, then publishes. */
  publish: (confirmHeldBack: boolean) => Promise<void>
  /** Saves, then opens the draft preview in a new tab. */
  openPreview: () => Promise<void>
  /** Clears the banner and any open confirmation. */
  clearMessages: () => void
}

/** Publishing, previewing and discarding the draft, with the banner and dialogs state that goes with them. */
export function usePublishing({ props, isBucket, backend, save, revRef, queue, discarding, setTermState }: PublishingArgs): Publishing {
  const [banner, setBanner] = useState<Banner | null>(null)
  // The steps that are not on the route, when publishing needs the author to confirm leaving them out.
  const [confirm, setConfirm] = useState<string[] | null>(null)
  const [published, setPublished] = useState(props.isPublished)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  // The id of the draft being edited, which changes when it is published. The draft preview link needs the current one.
  const versionRef = useRef(props.versionId)

  /** Throws the draft away and goes back to the published version: waits for any save in flight, resets the draft on the server, and reloads. */
  const discardDraft = useCallback(async () => {
    discarding.current = true
    await queue.current
    let failure = ''
    const result = await backend.discard?.().catch((error: unknown) => {
      failure = error instanceof Error ? error.message : String(error)
      return null
    })
    if (!result) {
      discarding.current = false
      setConfirmDiscard(false)
      // The server's own message is shown, so a missing mutation (an API that has not been restarted) or a rejected reset can be told apart from a bad connection.
      return setBanner({ tone: 'error', text: `Could not discard the draft${failure ? `: ${failure}` : '. Check your connection and try again.'}` })
    }
    window.location.reload()
  }, [backend, discarding, queue])

  /** Saves pending changes, then publishes. Held back nodes ask for a confirmation first. */
  const publish = useCallback(
    async (confirmHeldBack: boolean) => {
      setBanner(null)
      await save()
      const data = await backend.publish(confirmHeldBack)
      if (!data) return setBanner({ tone: 'error', text: 'Could not publish. Check your connection and try again.' })
      if (data.ok) {
        // The draft just published is now the published version; carry on saving into the new draft, or the next save would be refused.
        if (data.draft) {
          revRef.current = data.draft.rev
          versionRef.current = data.draft.versionId
        }
        setConfirm(null)
        setPublished(true)
        if (!isBucket) setTermState((t) => ({ ...t, locked: true }))
        const unplaced = data.heldBack.length
        const review = unplaced ? ` ${unplaced} ${unplaced === 1 ? 'step is' : 'steps are'} not on the route and shown as they are; the roadmap is marked as needing review.` : ''
        return setBanner({ tone: 'ok', text: (isBucket ? 'Published. Every roadmap that uses this block now shows this version.' : 'Published. Everyone can now see this version.') + review })
      }
      if (data.needsConfirm) return setConfirm(data.heldBack)
      setBanner({ tone: 'error', text: data.message })
    },
    [save, backend, isBucket, revRef, setTermState],
  )

  /** Saves pending changes so the preview shows the latest draft, then opens the draft preview in a new tab. */
  const openPreview = useCallback(async () => {
    // The tab opens straight from the click so the browser allows it, then goes to the preview once the draft is saved.
    const tab = window.open('', '_blank')
    await save()
    const url = `/admin/roadmaps/${props.roadmapId}/preview?v=${versionRef.current}`
    if (tab) tab.location.href = url
    else window.open(url, '_blank')
  }, [save, props.roadmapId])

  const clearMessages = useCallback(() => {
    setBanner(null)
    setConfirm(null)
  }, [])

  return { banner, setBanner, confirm, setConfirm, published, confirmDiscard, setConfirmDiscard, discardDraft, publish, openPreview, clearMessages }
}

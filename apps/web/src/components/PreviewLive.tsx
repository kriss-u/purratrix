'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** The channel the editor announces saved drafts on. Both tabs build the name the same way. */
export const previewChannel = (roadmapId: string) => `purratrix-preview-${roadmapId}`

/**
 * Sits on the draft preview page and reloads its data whenever the editor in another tab saves the draft.
 */
export function PreviewLive({ roadmapId }: { roadmapId: string }) {
  const router = useRouter()
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(previewChannel(roadmapId))
    channel.onmessage = () => router.refresh()
    return () => channel.close()
  }, [roadmapId, router])
  return null
}

import { RoadmapDoc, type CompileIssue, type Registry, type RoadmapDocT } from '@purratrix/graph-core'
import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { docToFlow, type FlowEdge, type FlowNode } from '../convert'
import { AUTOSAVE_DELAY_MS } from '../editorConstants'
import type { SaveStatus } from '../editorTypes'
import type { useEditorBackend } from '../useEditorBackend'

type Args = {
  backend: ReturnType<typeof useEditorBackend>
  docJson: string
  latestJson: MutableRefObject<string>
  valid: boolean
  initialJson: string
  rev: number
  base: MutableRefObject<RoadmapDocT>
  registry: Registry
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
}

/**
 * Saves the document a moment after it stops changing. Saves are chained so they never overlap, and the server's revision is tracked so a
 * stale editor is told ("conflict") rather than overwriting someone else's work.
 */
export function useAutosave({ backend, docJson, latestJson, valid, initialJson, rev, base, registry, setNodes, setEdges }: Args) {
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [serverIssues, setServerIssues] = useState<CompileIssue[] | null>(null)
  const revRef = useRef(rev)
  const lastSaved = useRef(initialJson)
  const queue = useRef<Promise<void>>(Promise.resolve())
  // Set while the draft is being thrown away, so the editor stops saving over the reset.
  const discarding = useRef(false)

  /** Saves the latest document if it differs from the last saved one. Calls are chained so saves never overlap. */
  const save = useCallback((): Promise<void> => {
    queue.current = queue.current.then(async () => {
      if (discarding.current) return
      const json = latestJson.current
      if (json === lastSaved.current) return
      if (!RoadmapDoc.safeParse(JSON.parse(json)).success) {
        setStatus('invalid')
        return
      }
      setStatus('saving')
      try {
        const data = await backend.save(JSON.parse(json), revRef.current)
        revRef.current = data.rev
        lastSaved.current = json
        base.current = JSON.parse(json) as RoadmapDocT
        setServerIssues(data.issues)
        setStatus(latestJson.current === json ? 'saved' : 'dirty')
      } catch (error) {
        setStatus(String(error).includes('changed since') ? 'conflict' : 'error')
      }
    })
    return queue.current
  }, [backend, latestJson, base])

  useEffect(() => {
    if (docJson === lastSaved.current) {
      setStatus((s) => (s === 'dirty' || s === 'invalid' ? 'saved' : s))
      return
    }
    setStatus((s) => (s === 'conflict' || s === 'saving' ? s : valid ? 'dirty' : 'invalid'))
    if (!valid) return
    const timer = setTimeout(() => void save(), AUTOSAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [docJson, valid, save])

  /** Discards everything changed since the last successful save and reloads the canvas from that saved version. Returns whether it did. */
  const revertToSaved = useCallback((): boolean => {
    if (!window.confirm('Discard changes since the last save? This cannot be undone.')) return false
    const saved = docToFlow(base.current, registry)
    setNodes(saved.nodes)
    setEdges(saved.edges)
    setStatus('saved')
    return true
  }, [base, registry, setNodes, setEdges])

  const canRevert = docJson !== lastSaved.current && status !== 'saving' && status !== 'conflict'

  return { status, serverIssues, save, revRef, queue, discarding, revertToSaved, canRevert }
}

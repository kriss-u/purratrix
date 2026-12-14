import { RoadmapDoc, type CompileIssue, type Registry, type RoadmapDocT } from '@purratrix/graph-core'
import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { docToFlow, type FlowEdge, type FlowNode } from '../flow'
import { AUTOSAVE_DELAY_MS } from '../editorConstants'
import type { SaveStatus } from '../editorTypes'
import type { EditorBackend } from '../useEditorBackend'

/** What `useAutosave` needs from the editor. */
export type AutosaveArgs = {
  /** The calls that save. */
  backend: EditorBackend
  /** The document as JSON; a change starts the save timer. */
  docJson: string
  /** The latest JSON, read when the save actually happens. */
  latestJson: MutableRefObject<string>
  /** Whether the document passes the schema. An invalid one is not sent. */
  valid: boolean
  /** The document the editor opened with, as JSON. */
  initialJson: string
  /** The draft's revision when the editor opened. */
  rev: number
  /** The last saved document, which a revert goes back to. */
  base: MutableRefObject<RoadmapDocT>
  /** The node types, for redrawing the canvas on a revert. */
  registry: Registry
  /** Changes the canvas nodes. */
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  /** Changes the canvas edges. */
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
}

/** What `useAutosave` gives the editor. */
export type Autosave = {
  /** Where saving stands, for the header. */
  status: SaveStatus
  /** What the server found when it last compiled the draft. */
  serverIssues: CompileIssue[] | null
  /** Saves now, after any save in flight. */
  save: () => Promise<void>
  /** The draft's current revision. */
  revRef: MutableRefObject<number>
  /** The chain of saves, to wait on. */
  queue: MutableRefObject<Promise<void>>
  /** Set while the draft is being discarded, so nothing is saved meanwhile. */
  discarding: MutableRefObject<boolean>
  /** Goes back to the last saved document. Returns whether it did. */
  revertToSaved: () => boolean
  /** Whether there is anything unsaved to go back from. */
  canRevert: boolean
}

/**
 * Saves the document a moment after it stops changing. Saves are chained so they never overlap, and the server's revision is tracked so a
 * stale editor is told ("conflict") rather than overwriting someone else's work.
 */
export function useAutosave({ backend, docJson, latestJson, valid, initialJson, rev, base, registry, setNodes, setEdges }: AutosaveArgs): Autosave {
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

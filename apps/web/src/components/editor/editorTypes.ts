import type { Registry, TermT } from '@ecm/graph-core'
import type { FlowEdge, FlowNode } from './convert'

/** A shared block as the roadmap editor needs it: to list it in the palette, and to draw and size it where it is placed. */
export type LibraryBlock = { id: string; title: string; doc: unknown; entryNodeId: string; exitNodeId: string }

/** A bucket as the roadmap editor needs it: its newest published document, with its own links read, to offer its items and to read linked steps. */
export type LibraryBucket = { id: string; title: string; doc: unknown }

export type EditorProps = {
  /** Empty when a shared block is being edited (see `block`). */
  roadmapId: string
  /** Set to edit a shared block instead of a roadmap: no stages, terms or start and end lines, and the route enters and leaves at the chosen steps. */
  block?: { id: string; title: string }
  /** Set to edit a bucket (a document of reusable items) instead of a roadmap. */
  bucket?: { id: string; title: string }
  /** The buckets a roadmap can import items from, and whose masters its linked steps read. */
  buckets?: LibraryBucket[]
  /** The shared blocks a roadmap can place, from the library. */
  library?: LibraryBlock[]
  versionId: string
  rev: number
  doc: unknown
  title: string
  program: string
  degree: string
  slug: string
  isPublished: boolean
  registry: Registry
  term: TermT | null
  degreeLevel: string | null
  termDates: Record<string, string>
  deadlinesLocked: boolean
}

export type Snapshot = { nodes: FlowNode[]; edges: FlowEdge[] }

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'invalid' | 'conflict' | 'error'

export type Banner = { tone: 'ok' | 'error'; text: string }

export type LineKind = 'startLine' | 'endLine'
export type Side = 'top' | 'right' | 'bottom' | 'left'

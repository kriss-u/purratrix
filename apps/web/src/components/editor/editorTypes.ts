import type { Registry, TermT } from '@purratrix/graph-core'
import type { RoadmapAccess } from '@/lib/access'
import type { ScheduleUse } from './RegistryContext'
import type { FlowEdge, FlowNode } from './convert'

/** A bucket as the roadmap editor needs it: its newest published document, with its own links read, to offer its items and to read linked steps. */
export type LibraryBucket = { id: string; title: string; doc: unknown }

export type EditorProps = {
  /** Empty when a bucket is being edited (see `bucket`). */
  roadmapId: string
  /** Set to edit a bucket (a document of reusable items) instead of a roadmap. */
  bucket?: { id: string; title: string }
  /** The buckets a roadmap can import items from, and whose masters its linked steps read. */
  buckets?: LibraryBucket[]
  versionId: string
  rev: number
  doc: unknown
  title: string
  /** Where the roadmap is listed, top of the tree first; empty for a block. */
  categoryPath: string[]
  slug: string
  isPublished: boolean
  registry: Registry
  term: TermT | null
  /** The schedule its default dates come from, and the one it picks itself (null follows its category). */
  schedule: ScheduleUse | null
  ownScheduleId: string | null
  termDates: Record<string, string>
  deadlinesLocked: boolean
  /** Who can open the roadmap; absent for a bucket. */
  access?: RoadmapAccess
}

export type Snapshot = { nodes: FlowNode[]; edges: FlowEdge[] }

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'invalid' | 'conflict' | 'error'

export type Banner = { tone: 'ok' | 'error'; text: string }

export type LineKind = 'startLine' | 'endLine'
export type Side = 'top' | 'right' | 'bottom' | 'left'

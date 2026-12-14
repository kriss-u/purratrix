/**
 * Types the editor's parts share.
 *
 * @module
 */

import type { Registry, TermT } from '@purratrix/graph-core'
import type { RoadmapAccess } from '@/lib/access'
import type { ScheduleUse } from './RegistryContext'
import type { FlowEdge, FlowNode } from './flow'

/** A bucket as the roadmap editor needs it: its newest published document, with its own links read, to offer its items and to read linked steps. */
export type LibraryBucket = {
  /** The bucket's public id. */
  id: string
  /** Its title. */
  title: string
  /** Its published document, unchecked as it arrives. */
  doc: unknown
}

/** The bucket being edited. */
export type EditedBucket = {
  /** Its public id. */
  id: string
  /** Its title. */
  title: string
}

/** What the editor opens with, loaded by its page. */
export type EditorProps = {
  /** Empty when a bucket is being edited (see `bucket`). */
  roadmapId: string
  /** Set to edit a bucket (a document of reusable items) instead of a roadmap. */
  bucket?: EditedBucket
  /** The buckets a roadmap can import items from, and whose masters its linked steps read. */
  buckets?: LibraryBucket[]
  /** The draft version's public id, for the preview link. */
  versionId: string
  /** The draft's revision: a save names it, and is refused if another came in between. */
  rev: number
  /** The draft document, unchecked as it arrives. */
  doc: unknown
  /** The roadmap's or bucket's title. */
  title: string
  /** Where the roadmap is listed, top of the tree first; empty for a block. */
  categoryPath: string[]
  /** The roadmap's address, `/roadmaps/<slug>`. */
  slug: string
  /** Whether a version is published. */
  isPublished: boolean
  /** The node and connector types. */
  registry: Registry
  /** The roadmap's term, if it has one. */
  term: TermT | null
  /** The schedule its default dates come from, and the one it picks itself (null follows its category). */
  schedule: ScheduleUse | null
  /** The schedule the roadmap sets itself; null follows its category. */
  ownScheduleId: string | null
  /** The date of each kind of deadline for the term, by key. */
  termDates: Record<string, string>
  /** Whether the term, schedule and dates are locked. Publishing locks them. */
  deadlinesLocked: boolean
  /** Who can open the roadmap; absent for a bucket. */
  access?: RoadmapAccess
}

/** The canvas at one moment, for undo and redo. */
export type Snapshot = {
  /** The nodes. */
  nodes: FlowNode[]
  /** The edges. */
  edges: FlowEdge[]
}

/** Where saving stands: saved, changed since, saving now, not valid to save, refused because someone else saved, or failed. */
export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'invalid' | 'conflict' | 'error'

/** A message across the top of the editor. */
export type Banner = {
  /** Good news, or a problem. */
  tone: 'ok' | 'error'
  /** What it says. */
  text: string
}

/** Which of a step's lines: the route's start or its end. */
export type LineKind = 'startLine' | 'endLine'
/** A side of a step. */
export type Side = 'top' | 'right' | 'bottom' | 'left'

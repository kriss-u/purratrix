/**
 * A run's live progress, for the editor's panel: a short stream of events and the latest working copy in Valkey, kept a day.
 *
 * @module
 */

import type { RoadmapDocT } from '@purratrix/graph-core'
import { redis } from '../redis.ts'

/**
 * What a run is doing, as it happens, for the editor's panel:
 * - `status`: a phase ("Reading 4 sources").
 * - `text`: the model's own words, a few at a time.
 * - `tool`: an edit the assistant made or tried, described by our code (`ok` false when it was refused).
 * - `step`: a step drafted so far.
 * - `usage`: tokens so far, in `n`.
 * - `preview`: the working copy changed (`n` counts the changes); fetch it to redraw the canvas.
 * - `done` and `failed`: the end.
 *
 * Text in events may come from the model, so it is shown only as text. Events hold no database ids: steps by document id, sources by number.
 */
export type RunEvent = {
  /** What happened (see above). */
  type: 'status' | 'text' | 'tool' | 'step' | 'usage' | 'preview' | 'done' | 'failed'
  /** What to show, for the kinds that say something. Cut to 2,000 characters. */
  text?: string
  /** For `tool`: whether the edit was made. */
  ok?: boolean
  /** For `usage` and `preview`: the count. */
  n?: number
}

/** An event as read back, with its stream id. */
export type StoredRunEvent = RunEvent & {
  /** Its id in the stream, which a later read asks from. */
  id: string
}

/** A page of a run's events. */
export type RunEventPage = {
  /** The events, oldest first. */
  events: StoredRunEvent[]
  /** The id to ask from next time; the same as asked when nothing is new. */
  cursor: string | null
}

/** A log in memory, with what was written to it for a test to check. */
export type MemoryLog = RunLog & {
  /** Every event, in order. */
  events: RunEvent[]
  /** Every working copy, in order. */
  previews: RoadmapDocT[]
}

/** Gathers the model's text into larger events (see `textStream`). */
export type TextStream = {
  /** Adds a piece of text, sending what has gathered when enough time has passed. */
  push(delta: string): void
  /** Sends what is left and waits until every event is written. */
  flush(): Promise<void>
}

/** Where a run reports to. Valkey in the API; a list in tests. */
export interface RunLog {
  /** Adds an event. */
  emit(event: RunEvent): Promise<void>
  /** Keeps the working copy for the canvas overlay and announces it. */
  preview(doc: RoadmapDocT): Promise<void>
  /** Whether the person asked the run to stop. */
  stopRequested(): Promise<boolean>
}

/** How long a finished run's events and preview are kept: enough to look back at, not a second store of the run. */
const KEEP_SECONDS = 24 * 60 * 60
/** The most events kept for one run; older ones go first. */
const MAX_EVENTS = 1000
/** The longest text one event holds. */
const MAX_TEXT = 2000

const key = (runId: string, part: 'events' | 'preview' | 'stop') => `assistant:run:${runId}:${part}`

/** The log of a run in Valkey: a capped stream of events, the latest working copy and the stop flag, all kept a day. */
export function valkeyLog(runId: string): RunLog {
  let previews = 0
  const emit = async (event: RunEvent) => {
    const e = event.text && event.text.length > MAX_TEXT ? { ...event, text: `${event.text.slice(0, MAX_TEXT)}…` } : event
    await redis.xadd(key(runId, 'events'), 'MAXLEN', '~', MAX_EVENTS, '*', 'e', JSON.stringify(e))
    await redis.expire(key(runId, 'events'), KEEP_SECONDS)
  }
  return {
    emit,
    async preview(doc) {
      await redis.set(key(runId, 'preview'), JSON.stringify(doc), 'EX', KEEP_SECONDS)
      await emit({ type: 'preview', n: ++previews })
    },
    stopRequested: async () => (await redis.exists(key(runId, 'stop'))) === 1,
  }
}

/** Events after `after` (an id from an earlier read), oldest first, with the id to ask from next time. */
export async function readEvents(runId: string, after: string | null, limit = 200): Promise<RunEventPage> {
  const rows = await redis.xrange(key(runId, 'events'), after ? `(${after}` : '-', '+', 'COUNT', limit)
  const events = rows.flatMap(([id, fields]) => {
    try {
      return [{ id, ...(JSON.parse(fields[1] ?? '{}') as RunEvent) }]
    } catch {
      return []
    }
  })
  return { events, cursor: events.at(-1)?.id ?? after }
}

/** The run's latest working copy, while it is kept. */
export async function readPreview(runId: string): Promise<RoadmapDocT | null> {
  const raw = await redis.get(key(runId, 'preview'))
  return raw ? (JSON.parse(raw) as RoadmapDocT) : null
}

/** Asks a run to stop. It notices between model calls and keeps what it did so far. */
export const requestStop = async (runId: string): Promise<void> => {
  await redis.set(key(runId, 'stop'), '1', 'EX', KEEP_SECONDS)
}

/** A log that keeps everything in memory, for tests and for code that runs a proposal without a queue. */
export function memoryLog(stopAfter?: () => boolean): MemoryLog {
  const events: RunEvent[] = []
  const previews: RoadmapDocT[] = []
  return {
    events,
    previews,
    emit: async (e) => void events.push(e),
    preview: async (doc) => {
      previews.push(doc)
      events.push({ type: 'preview', n: previews.length })
    },
    stopRequested: async () => stopAfter?.() ?? false,
  }
}

/**
 * Passes the model's text on in pieces of a few words, at most twice a second, rather than one event per token. `flush` sends what is left.
 */
export function textStream(log: RunLog, everyMs = 500): TextStream {
  let pending = ''
  let last = 0
  let sending: Promise<void> = Promise.resolve()
  const send = () => {
    if (!pending) return
    const text = pending
    pending = ''
    last = Date.now()
    sending = sending.then(() => log.emit({ type: 'text', text })).catch(() => {})
  }
  return {
    push(delta: string) {
      pending += delta
      if (Date.now() - last >= everyMs) send()
    },
    async flush() {
      send()
      await sending
    },
  }
}

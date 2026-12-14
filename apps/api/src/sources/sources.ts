import { createHash } from 'node:crypto'
import { and, asc, count, eq } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { db } from '../db.ts'
import { roadmap, roadmapSource } from '../tables.ts'
import { extractText, SourceError, type SourceErrorCode } from './extract.ts'
import { fetchSource } from './fetchUrl.ts'

export const MAX_SOURCES_PER_ROADMAP = 20

/** What editors are told for each refusal. None of it repeats the file, the page or the server's answer. */
const MESSAGES: Record<SourceErrorCode | 'SOURCE_LIMIT', string> = {
  SOURCE_UNSUPPORTED: 'Only PDF, Word (.docx), web pages, Markdown and plain text can be read.',
  SOURCE_NO_TEXT: 'This file has no text to read. A scanned document needs text recognition first.',
  SOURCE_TOO_BIG: 'Sources can be up to 20 MB.',
  SOURCE_UNREADABLE: 'The file could not be read. It may be damaged or protected.',
  SOURCE_FETCH_REFUSED: 'That address cannot be fetched. Use a public http or https web address.',
  SOURCE_FETCH_FAILED: 'The page could not be fetched.',
  SOURCE_LIMIT: `A roadmap can have up to ${MAX_SOURCES_PER_ROADMAP} sources. Remove one first.`,
}

/** A refusal as a GraphQL error with a fixed message and the code as its extension, so the web app can show it. */
export function sourceGraphQLError(e: unknown): unknown {
  if (e instanceof SourceError) return new GraphQLError(MESSAGES[e.code], { extensions: { code: e.code } })
  return e
}

export type SourceSummary = { id: string; kind: string; name: string; url: string | null; contentType: string; chars: number; pages: number; fetchedAt: Date }

async function roomFor(roadmapId: string) {
  const [found] = await db.select({ id: roadmap.id }).from(roadmap).where(eq(roadmap.id, roadmapId)).limit(1)
  if (!found) throw new GraphQLError('Roadmap not found', { extensions: { code: 'NOT_FOUND' } })
  const [{ n }] = (await db.select({ n: count() }).from(roadmapSource).where(eq(roadmapSource.roadmapId, roadmapId))) as [{ n: number }]
  if (n >= MAX_SOURCES_PER_ROADMAP) throw new GraphQLError(MESSAGES.SOURCE_LIMIT, { extensions: { code: 'SOURCE_LIMIT' } })
}

/** A file name fit to show: no path, no control characters, at most 200 characters. */
export function cleanName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200)
  return clean || 'Untitled'
}

async function store(roadmapId: string, userId: string | null, s: { kind: 'file' | 'url'; name: string; url: string | null; contentType: string; bytes: Uint8Array }): Promise<SourceSummary> {
  const pages = await extractText(s.bytes, s.contentType, s.name)
  const [row] = await db
    .insert(roadmapSource)
    .values({
      roadmapId,
      kind: s.kind,
      name: s.name,
      url: s.url,
      contentType: s.contentType.split(';')[0]!.trim().slice(0, 120) || 'application/octet-stream',
      sha256: createHash('sha256').update(s.bytes).digest('hex'),
      textPages: pages,
      chars: pages.reduce((n, p) => n + p.length, 0),
      createdBy: userId,
    })
    .returning()
  return summary(row!)
}

function summary(r: typeof roadmapSource.$inferSelect): SourceSummary {
  return { id: r.id, kind: r.kind, name: r.name, url: r.url, contentType: r.contentType, chars: r.chars, pages: (r.textPages as string[]).length, fetchedAt: r.fetchedAt }
}

/** Reads an uploaded file and keeps its text as a source of the roadmap. */
export async function addFileSource(roadmapId: string, userId: string, file: { name: string; contentType: string; bytes: Uint8Array }): Promise<SourceSummary> {
  await roomFor(roadmapId)
  return store(roadmapId, userId, { kind: 'file', name: cleanName(file.name), url: null, contentType: file.contentType, bytes: file.bytes })
}

/** Fetches a web page or document (with every guard in fetchSource) and keeps its text as a source of the roadmap. */
export async function addUrlSource(roadmapId: string, userId: string, url: string): Promise<SourceSummary> {
  await roomFor(roadmapId)
  const got = await fetchSource(url)
  const u = new URL(got.url)
  const name = cleanName(decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '') || u.hostname)
  return store(roadmapId, userId, { kind: 'url', name: `${u.hostname}: ${name}`.slice(0, 200), url: got.url, contentType: got.contentType, bytes: got.bytes })
}

export async function listSources(roadmapId: string): Promise<SourceSummary[]> {
  return (await db.select().from(roadmapSource).where(eq(roadmapSource.roadmapId, roadmapId)).orderBy(asc(roadmapSource.createdAt))).map(summary)
}

/** The sources' text, for a run. */
export async function sourceTexts(roadmapId: string, ids?: string[]): Promise<{ id: string; name: string; pages: string[] }[]> {
  const rows = await db.select().from(roadmapSource).where(eq(roadmapSource.roadmapId, roadmapId)).orderBy(asc(roadmapSource.createdAt))
  return rows.filter((r) => !ids || ids.includes(r.id)).map((r) => ({ id: r.id, name: r.name, pages: r.textPages as string[] }))
}

/** Removes a source. Citations of it go with it; drafts are not touched. */
export async function removeSource(roadmapId: string, sourceId: string): Promise<boolean> {
  const gone = await db.delete(roadmapSource).where(and(eq(roadmapSource.id, sourceId), eq(roadmapSource.roadmapId, roadmapId))).returning({ id: roadmapSource.id })
  return gone.length > 0
}

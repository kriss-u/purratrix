/**
 * Bucket links, kept out of documents: on save the bucket ids are taken out of a document into a link table, and on read they are merged back in, so
 * no database id is stored in JSON.
 *
 * @module
 */

import { GraphQLError } from 'graphql'
import { eq, inArray } from 'drizzle-orm'
import { bucket, bucketVersionLink, db, roadmapVersionLink } from './db.ts'

/** Which kind of version a document belongs to, and so which link table holds its bucket links. */
export type VersionKind = 'roadmap' | 'bucket'
/** One linked step (`node`) or connector (`edge`) in a document, and the bucket it comes from. */
export type DocLink = {
  /** `node` for a step, `edge` for a connector. */
  elementKind: 'node' | 'edge'
  /** Its id in the document. */
  elementId: string
  /** The bucket it is linked to. */
  bucketId: string
}

/** A document with its bucket ids taken out, and the ids as rows (see `splitLinks`). */
export type SplitDoc<T> = {
  /** The document, without bucket ids. */
  doc: T
  /** The links, for the link table. */
  links: DocLink[]
}

/** A version row: its id and its document. */
export type VersionRow = {
  /** The version's id. */
  id: string
  /** Its document. */
  doc: unknown
}

/** The database, or a transaction on it: the parts these functions use, so a caller can pass either. */
export type Executor = Pick<typeof db, 'select' | 'insert' | 'delete'>
type Element = { id?: unknown; ref?: Record<string, unknown> & { bucketId?: unknown } }
type Doc = { nodes?: Element[]; edges?: Element[] }

const tableOf = (kind: VersionKind) => (kind === 'roadmap' ? roadmapVersionLink : bucketVersionLink)

/**
 * Takes the bucket ids out of a document's links, for storing: the document keeps the rest of each `ref` (the master's id, the anchor) and the
 * bucket ids come back as rows for the link table. A document without links comes back unchanged.
 */
export function splitLinks<T>(doc: T): SplitDoc<T> {
  const d = doc as Doc
  const links: DocLink[] = []
  const seen = new Set<string>()
  const strip = (kind: DocLink['elementKind']) => (x: Element) => {
    const ref = x?.ref
    if (!ref || typeof ref.bucketId !== 'string' || typeof x.id !== 'string') return x
    // Ids are unique within a document; a repeated one keeps its first link rather than failing the save on the primary key.
    if (!seen.has(`${kind}:${x.id}`)) links.push({ elementKind: kind, elementId: x.id, bucketId: ref.bucketId })
    seen.add(`${kind}:${x.id}`)
    const { bucketId: _bucketId, ...rest } = ref
    return { ...x, ref: rest }
  }
  const linked = (x: Element) => typeof x?.ref?.bucketId === 'string'
  if (!d?.nodes?.some(linked) && !d?.edges?.some(linked)) return { doc, links }
  const out = { ...d, ...(d.nodes && { nodes: d.nodes.map(strip('node')) }), ...(d.edges && { edges: d.edges.map(strip('edge')) }) }
  return { doc: out as T, links }
}

/** Puts the bucket ids of `links` back into a stored document's refs, giving the document the editor and compiler work with. */
export function mergeLinks<T>(doc: T, links: readonly DocLink[]): T {
  if (!links.length) return doc
  const byId = new Map(links.map((l) => [`${l.elementKind}:${l.elementId}`, l.bucketId]))
  const d = doc as Doc
  const put = (kind: DocLink['elementKind']) => (x: Element) => {
    const bucketId = typeof x?.id === 'string' ? byId.get(`${kind}:${x.id}`) : undefined
    return bucketId && x.ref ? { ...x, ref: { bucketId, ...x.ref } } : x
  }
  return { ...d, ...(d.nodes && { nodes: d.nodes.map(put('node')) }), ...(d.edges && { edges: d.edges.map(put('edge')) }) } as T
}

/** The stored links of each version, by version id. */
export async function readLinks(kind: VersionKind, versionIds: readonly string[], tx: Pick<typeof db, 'select'> = db): Promise<Map<string, DocLink[]>> {
  const out = new Map<string, DocLink[]>()
  if (!versionIds.length) return out
  const table = tableOf(kind)
  const rows = await tx.select().from(table).where(inArray(table.versionId, [...new Set(versionIds)]))
  for (const r of rows) {
    const list = out.get(r.versionId) ?? []
    list.push({ elementKind: r.elementKind as DocLink['elementKind'], elementId: r.elementId, bucketId: r.bucketId })
    out.set(r.versionId, list)
  }
  return out
}

/** Version rows with their documents' links merged back in, read in one query. */
export async function withLinks<R extends VersionRow>(kind: VersionKind, rows: R[], tx: Pick<typeof db, 'select'> = db): Promise<R[]> {
  const links = await readLinks(kind, rows.map((r) => r.id), tx)
  return rows.map((r) => ({ ...r, doc: mergeLinks(r.doc, links.get(r.id) ?? []) }))
}

/** One version row with its document's links merged back in. */
export async function withLinksOne<R extends VersionRow>(kind: VersionKind, row: R | undefined, tx: Pick<typeof db, 'select'> = db): Promise<R | undefined> {
  return row ? (await withLinks(kind, [row], tx))[0] : undefined
}

/**
 * Replaces a version's stored links. A link to a bucket that does not exist is refused here with a clear message, before the foreign key would refuse
 * it with a database error.
 */
export async function writeLinks(tx: Executor, kind: VersionKind, versionId: string, links: readonly DocLink[]): Promise<void> {
  const table = tableOf(kind)
  await tx.delete(table).where(eq(table.versionId, versionId))
  if (!links.length) return
  const wanted = [...new Set(links.map((l) => l.bucketId))]
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const found = wanted.every((id) => uuid.test(id)) ? await tx.select({ id: bucket.id }).from(bucket).where(inArray(bucket.id, wanted)) : []
  if (found.length !== wanted.length) throw new GraphQLError('A linked step points at a bucket that does not exist', { extensions: { code: 'BAD_USER_INPUT' } })
  await tx.insert(table).values(links.map((l) => ({ versionId, ...l })))
}

/** The ids of the versions of `kind` that link to a bucket. */
export async function versionsLinking(kind: VersionKind, bucketId: string): Promise<string[]> {
  const table = tableOf(kind)
  const rows = await db.selectDistinct({ id: table.versionId }).from(table).where(eq(table.bucketId, bucketId))
  return rows.map((r) => r.id)
}

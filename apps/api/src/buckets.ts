/**
 * Loading the buckets a document links to, for the compiler.
 *
 * @module
 */

import { MAX_REF_DEPTH, hasLinks, parseRoadmapDoc, type BucketInput } from '@purratrix/graph-core'
import { and, eq, inArray } from 'drizzle-orm'
import { bucket, bucketVersion, db } from './db.ts'
import { withLinks } from './docLinks.ts'

/** The buckets a document links to (a step's or connector's `ref`), by id. */
function linkedBucketIds(doc: unknown): string[] {
  const d = doc as { nodes?: { ref?: { bucketId?: string } }[]; edges?: { ref?: { bucketId?: string } }[] }
  return [...new Set([...(d?.nodes ?? []), ...(d?.edges ?? [])].flatMap((x) => (x.ref?.bucketId ? [x.ref.bucketId] : [])))]
}

/**
 * Loads the newest published version of every active bucket that the document links to, and of the buckets those link to in turn (up to the depth the
 * compiler follows), ready for the compiler. A bucket that is archived or has never been published is left out, so the compiler reports the link as missing.
 * A document with no links does not touch the database.
 */
export async function bucketsForDoc(doc: unknown): Promise<Map<string, BucketInput>> {
  const out = new Map<string, BucketInput>()
  let wanted = linkedBucketIds(doc)
  for (let level = 0; level < MAX_REF_DEPTH && wanted.length; level++) {
    const rows = await withLinks(
      'bucket',
      await db
        .select({ id: bucketVersion.id, bucketId: bucket.id, title: bucket.title, doc: bucketVersion.doc })
        .from(bucket)
        .innerJoin(bucketVersion, and(eq(bucketVersion.bucketId, bucket.id), eq(bucketVersion.state, 'published')))
        .where(and(inArray(bucket.id, wanted), eq(bucket.state, 'active'))),
    )
    const next: string[] = []
    for (const r of rows) {
      const parsed = parseRoadmapDoc(r.doc)
      out.set(r.bucketId, { id: r.bucketId, title: r.title, doc: parsed })
      if (hasLinks(parsed)) next.push(...linkedBucketIds(parsed))
    }
    wanted = [...new Set(next)].filter((id) => !out.has(id))
  }
  return out
}

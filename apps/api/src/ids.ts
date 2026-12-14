/**
 * Public ids. Rows are keyed by UUIDv7 inside the database, which keeps B-tree inserts in order, but a v7 id carries its creation time to the
 * millisecond. So no raw id ever leaves the API: each one is encrypted on the way out and decrypted on the way in.
 *
 * A UUID is exactly one AES block, so encrypting it is a single application of the block cipher, a keyed permutation of 128-bit values.
 * Nothing is chained, padded or randomised, which is what an id needs: the same row always gets the same public id, and two rows never share
 * one. AES-256 keeps about 128 bits of security even against Grover's algorithm on a quantum computer.
 *
 * A public id is one character naming the key, then the 16 encrypted bytes in base64url: 23 characters, such as `1kQ3v…`. Several keys can be
 * configured so one can be replaced without breaking links: new ids use the first key, and an id made with an older key still decodes.
 * This hides creation times and stops anyone counting or guessing ids. It does not authorize anything; permission checks still do that.
 *
 * @module
 */

import { createCipheriv, createDecipheriv } from 'node:crypto'
import { env } from './env.ts'

const PUBLIC_ID = /^([0-9a-z])([A-Za-z0-9_-]{22})$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** One key for public ids. */
export type Key = {
  /** Its version, which starts every public id made with it. */
  version: string
  /** The 32-byte AES key. */
  key: Buffer
}

/** Parses `ID_ENCRYPTION_KEYS`: comma-separated `<version>:<64 hex characters>`, newest first. */
export function parseIdKeys(value: string): Key[] {
  const keys = value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = /^([0-9a-z]):([0-9a-f]{64})$/i.exec(part)
      if (!match) throw new Error('ID_ENCRYPTION_KEYS entries look like 1:<64 hex characters> (openssl rand -hex 32)')
      return { version: match[1]!.toLowerCase(), key: Buffer.from(match[2]!, 'hex') }
    })
  if (!keys.length) throw new Error('ID_ENCRYPTION_KEYS needs at least one key')
  if (new Set(keys.map((k) => k.version)).size !== keys.length) throw new Error('ID_ENCRYPTION_KEYS has the same version twice')
  return keys
}

/** Turns database ids into public ids and back. */
export type IdCodec = {
  /** The public id for a UUID, made with the newest key. */
  encode: (uuid: string) => string
  /** The UUID behind a public id, or null for anything that was not made by `encode` with a configured key. */
  decode: (publicId: string) => string | null
}

/**
 * Makes the codec for a list of keys, newest first. A public id is the key's version followed by the UUID encrypted as one AES block, so it
 * reveals nothing about the row and can't be guessed; the version lets an old key still decode ids made before a new one was added.
 */
export function idCodec(keys: Key[]): IdCodec {
  const current = keys[0]!
  const byVersion = new Map(keys.map((k) => [k.version, k.key]))

  const encode = (uuid: string): string => {
    if (!UUID.test(uuid)) throw new Error('Only a UUID can be made into a public id')
    const cipher = createCipheriv('aes-256-ecb', current.key, null).setAutoPadding(false)
    const block = Buffer.concat([cipher.update(Buffer.from(uuid.replaceAll('-', ''), 'hex')), cipher.final()])
    return current.version + block.toString('base64url')
  }

  /** The UUID behind a public id, or null for anything that was not made by `encode` with a configured key. */
  const decode = (publicId: string): string | null => {
    const match = PUBLIC_ID.exec(publicId)
    const key = match && byVersion.get(match[1]!)
    if (!key) return null
    const bytes = Buffer.from(match![2]!, 'base64url')
    if (bytes.length !== 16) return null
    const decipher = createDecipheriv('aes-256-ecb', key, null).setAutoPadding(false)
    const hex = Buffer.concat([decipher.update(bytes), decipher.final()]).toString('hex')
    // A forged or mistyped id decrypts to noise. Real ids are v4 (older rows) or v7 with the RFC 9562 variant, which turns away about 31 in 32
    // of them. The rest decode to a random UUID that matches no row: this check only catches typos early, it is not what keeps ids unguessable.
    if (!'47'.includes(hex[12]!) || !'89ab'.includes(hex[16]!)) return null
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }

  return { encode, decode }
}

const codec = idCodec(parseIdKeys(env.ID_ENCRYPTION_KEYS))
/** The public id for a database id, with the configured keys. */
export const encodeId = codec.encode
/** The database id behind a public id, or null for one that isn't valid. */
export const decodeId = codec.decode

/** A document's links to buckets, rewritten with `map`: public ids on the way to a client, database ids on the way back. */
export function mapDocBucketIds(doc: unknown, map: (id: string) => string): unknown {
  if (!doc || typeof doc !== 'object') return doc
  const d = doc as { nodes?: unknown; edges?: unknown }
  const withRef = (items: unknown) =>
    Array.isArray(items)
      ? items.map((item) => {
          const ref = item && typeof item === 'object' ? (item as { ref?: { bucketId?: unknown } }).ref : undefined
          return ref && typeof ref.bucketId === 'string' ? { ...item, ref: { ...ref, bucketId: map(ref.bucketId) } } : item
        })
      : items
  return { ...d, ...(d.nodes !== undefined && { nodes: withRef(d.nodes) }), ...(d.edges !== undefined && { edges: withRef(d.edges) }) }
}

/**
 * Returns `value` with every string that is exactly a UUID replaced by null, and calls `found` with where they were.
 * JSON leaves the API without passing through PublicID, so this is the backstop for a database id slipping into a document or graph.
 * Only whole values count: authored text such as a link URL may contain a UUID and is left alone. When nothing is found, `value` itself is returned.
 */
export function withholdRawIds(value: unknown, found: (paths: string[]) => void): unknown {
  const paths: string[] = []
  const walk = (v: unknown, path: string): unknown => {
    if (typeof v === 'string') {
      if (!UUID.test(v)) return v
      paths.push(path || '(root)')
      return null
    }
    if (Array.isArray(v)) {
      let out: unknown[] | undefined
      v.forEach((item, i) => {
        const next = walk(item, `${path}[${i}]`)
        if (next !== item) (out ??= v.slice())[i] = next
      })
      return out ?? v
    }
    if (v && typeof v === 'object') {
      let out: Record<string, unknown> | undefined
      for (const [k, item] of Object.entries(v)) {
        const next = walk(item, path ? `${path}.${k}` : k)
        if (next !== item) (out ??= { ...(v as Record<string, unknown>) })[k] = next
      }
      return out ?? v
    }
    return v
  }
  const result = walk(value, '')
  if (paths.length) found(paths)
  return result
}

let reportWithheld = (paths: string[]) => console.error(JSON.stringify({ msg: 'raw database id withheld from a response', paths }))
/** Lets the server send withheld-id reports to its own logger. */
export function onRawIdsWithheld(report: (paths: string[]) => void) {
  reportWithheld = report
}
/** Reports where in a response raw database ids were withheld, so the leak can be fixed. */
export const reportRawIds = (paths: string[]): void => reportWithheld(paths)

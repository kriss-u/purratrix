/**
 * Fetching a web page as a source, guarded against reaching the server's own network: only http(s) on the usual ports, no private, loopback or
 * link-local addresses, checked again after each redirect.
 *
 * @module
 */

import { lookup as dnsLookup } from 'node:dns'
import { request as httpRequest, type IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'
import { MAX_SOURCE_BYTES, SourceError } from './extract.ts'

/**
 * Addresses a fetched web page may never come from: this machine, private and shared networks, link-local (cloud metadata lives there), multicast and
 * the documentation ranges. Otherwise an editor could make the server read things only it can reach.
 */
const blocked = new BlockList()
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, bits, 'ipv4')
for (const [net, bits] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const)
  blocked.addSubnet(net, bits, 'ipv6')

/** True when the server must not connect to this address. IPv4 written inside IPv6 (::ffff:10.0.0.1) is judged as the IPv4 address it is. */
export function isBlockedAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)
  if (mapped) return blocked.check(mapped[1]!, 'ipv4')
  const family = isIP(address)
  if (family === 0) return true
  return blocked.check(address, family === 4 ? 'ipv4' : 'ipv6')
}

/**
 * Resolves a host name the way the connection will, and refuses it when any address it has is blocked. It runs inside the connection itself, so a name
 * cannot resolve to a public address for a check and a private one for the request.
 */
export const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '', 0)
    const list = addresses as unknown as { address: string; family: number }[]
    if (!list.length || list.some((a) => isBlockedAddress(a.address))) return callback(new SourceError('SOURCE_FETCH_REFUSED') as unknown as NodeJS.ErrnoException, '', 0)
    if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: typeof list) => void)(null, list)
    callback(null, list[0]!.address, list[0]!.family)
  })
}

const MAX_REDIRECTS = 3
const TIMEOUT_MS = 20_000
const ACCEPTED = /^(text\/html|application\/xhtml\+xml|text\/plain|text\/markdown|application\/pdf|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)\b/i

/** What was fetched. */
export type Fetched = {
  /** Where it was in the end, after redirects. */
  url: string
  /** The type the server said it is. */
  contentType: string
  /** Its bytes. */
  bytes: Uint8Array
}

/** Checks a URL before anything is fetched: http or https on the usual ports, no user name or password in it, and not an address literal that is blocked. */
export function checkUrl(raw: string, anyPort = false): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new SourceError('SOURCE_FETCH_REFUSED')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new SourceError('SOURCE_FETCH_REFUSED')
  if (url.username || url.password) throw new SourceError('SOURCE_FETCH_REFUSED')
  if (!anyPort && url.port && url.port !== '80' && url.port !== '443') throw new SourceError('SOURCE_FETCH_REFUSED')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (isIP(host) && isBlockedAddress(host)) throw new SourceError('SOURCE_FETCH_REFUSED')
  if (host === 'localhost' || host.endsWith('.localhost')) throw new SourceError('SOURCE_FETCH_REFUSED')
  url.hash = ''
  return url
}

/** Settings for tests. */
export type FetchOptions = {
  /** Resolves host names; tests pass one that answers with chosen addresses. */
  lookup?: LookupFunction
  /** Allows any port, so a test can fetch from a local server. */
  allowAnyPort?: boolean
}

/**
 * Fetches a web page or document for the assistant, with every guard on: the URL is checked, every address the name resolves to is checked as the
 * connection is made, each redirect is checked again (at most three), and the body must be a type the assistant reads and no bigger than a file upload.
 * `options` exist for tests, which serve pages from this machine on a spare port through a lookup of their own; every other check still applies.
 */
export async function fetchSource(raw: string, options: FetchOptions = {}): Promise<Fetched> {
  let url = checkUrl(raw, options.allowAnyPort)
  for (let hop = 0; ; hop++) {
    const res = await get(url, options.lookup ?? guardedLookup)
    const status = res.statusCode ?? 0
    if (status >= 300 && status < 400 && res.headers.location) {
      res.resume()
      if (hop >= MAX_REDIRECTS) throw new SourceError('SOURCE_FETCH_FAILED')
      const next = new URL(res.headers.location, url).toString()
      url = checkUrl(next, options.allowAnyPort)
      continue
    }
    if (status !== 200) {
      res.resume()
      throw new SourceError('SOURCE_FETCH_FAILED')
    }
    const contentType = String(res.headers['content-type'] ?? '')
    if (!ACCEPTED.test(contentType)) {
      res.resume()
      throw new SourceError('SOURCE_UNSUPPORTED')
    }
    const declared = Number(res.headers['content-length'])
    if (declared > MAX_SOURCE_BYTES) {
      res.destroy()
      throw new SourceError('SOURCE_TOO_BIG')
    }
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of res as AsyncIterable<Buffer>) {
      size += chunk.length
      if (size > MAX_SOURCE_BYTES) {
        res.destroy()
        throw new SourceError('SOURCE_TOO_BIG')
      }
      chunks.push(chunk)
    }
    return { url: url.toString(), contentType, bytes: new Uint8Array(Buffer.concat(chunks)) }
  }
}

function get(url: URL, lookup: LookupFunction): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === 'https:' ? httpsRequest : httpRequest)(
      url,
      { method: 'GET', lookup, timeout: TIMEOUT_MS, headers: { 'user-agent': 'Purratrix source reader', accept: 'text/html,application/pdf,text/plain;q=0.9,*/*;q=0.1' } },
      resolve,
    )
    req.on('timeout', () => req.destroy(new SourceError('SOURCE_FETCH_FAILED')))
    req.on('error', (e) => reject(e instanceof SourceError ? e : new SourceError((e as { code?: string }).code === 'SOURCE_FETCH_REFUSED' ? 'SOURCE_FETCH_REFUSED' : 'SOURCE_FETCH_FAILED')))
    req.end()
  })
}

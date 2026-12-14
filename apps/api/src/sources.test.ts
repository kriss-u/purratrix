import assert from 'node:assert/strict'
import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo, LookupFunction } from 'node:net'
import test from 'node:test'
import { extractText, sniff, SourceError } from './sources/extract.ts'
import { checkUrl, fetchSource, guardedLookup, isBlockedAddress } from './sources/fetchUrl.ts'

/** A one-page PDF whose page shows `lines`, with a correct cross-reference table. No lines makes a page with no text, as a scan would have. */
function pdf(lines: string[]): Uint8Array {
  const stream = lines.length ? `BT /F1 12 Tf 72 720 Td 14 TL ${lines.map((l) => `(${l}) Tj T*`).join(' ')} ET` : '0 0 m 100 100 l S'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = '%PDF-1.4\n'
  const offsets = objects.map((o, i) => {
    const at = out.length
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
    return at
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new TextEncoder().encode(out)
}

const code = (c: string) => (e: unknown) => e instanceof SourceError && e.code === c

test('addresses on this machine, private networks, link-local and IPv4 inside IPv6 are blocked', () => {
  for (const a of ['127.0.0.1', '10.1.2.3', '172.16.5.4', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', '::ffff:127.0.0.1', '::ffff:10.0.0.1', 'fe80::1', 'fd00::1', 'not-an-ip'])
    assert.equal(isBlockedAddress(a), true, a)
  for (const a of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) assert.equal(isBlockedAddress(a), false, a)
})

test('only plain http(s) URLs on the usual ports pass, with no credentials and no local hosts', () => {
  for (const u of ['file:///etc/passwd', 'ftp://example.com/x', 'gopher://example.com', 'http://user:pw@example.com/', 'http://127.0.0.1/', 'http://[::1]/', 'http://[::ffff:7f00:1]/', 'http://localhost/', 'http://a.localhost/', 'http://example.com:8080/', 'not a url'])
    assert.throws(() => checkUrl(u), code('SOURCE_FETCH_REFUSED'), u)
  assert.equal(checkUrl('https://example.com/guide#part-2').toString(), 'https://example.com/guide')
})

test('the lookup made while connecting refuses a name that resolves to a blocked address', async () => {
  const err = await new Promise<unknown>((resolve) => guardedLookup('localhost', {}, (e) => resolve(e)))
  assert.ok(code('SOURCE_FETCH_REFUSED')(err))
})

/** Serves pages from this machine under made-up names; the lookup stands in for DNS and still blocks what the real one would. */
async function site(routes: Record<string, (res: ServerResponse) => void>) {
  const server = createServer((req, res) => (routes[req.url ?? ''] ?? ((r: ServerResponse) => r.writeHead(404).end()))(res))
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const port = (server.address() as AddressInfo).port
  const names: Record<string, string> = { 'docs.test': '127.0.0.1', 'inside.test': '10.0.0.5' }
  const lookup: LookupFunction = (host, options, cb) => {
    const address = names[host]
    if (!address) return cb(Object.assign(new Error('not found'), { code: 'ENOTFOUND' }), '', 0)
    if (address !== '127.0.0.1' && isBlockedAddress(address)) return cb(new SourceError('SOURCE_FETCH_REFUSED') as unknown as NodeJS.ErrnoException, '', 0)
    if ((options as { all?: boolean }).all) return (cb as unknown as (e: null, a: unknown) => void)(null, [{ address, family: 4 }])
    cb(null, address, 4)
  }
  return { base: `http://docs.test:${port}`, port, fetch: (path: string) => fetchSource(`http://docs.test:${port}${path}`, { lookup, allowAnyPort: true }), close: () => server.close() }
}

test('a page is fetched, following a redirect, and its text read without scripts or menus', async () => {
  const s = await site({
    '/old': (res) => res.writeHead(301, { location: '/guide' }).end(),
    '/guide': (res) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<html><nav>Home | About</nav><h1>Adopting</h1><p>Apply by <b>March 1</b>.</p><script>steal()</script></html>'),
  })
  try {
    const got = await s.fetch('/old')
    assert.equal(got.url, `${s.base}/guide`)
    const [text] = await extractText(got.bytes, got.contentType, 'guide.html')
    assert.match(text!, /ADOPTING/i)
    assert.match(text!, /Apply by March 1\./)
    assert.doesNotMatch(text!, /steal|About/)
  } finally {
    s.close()
  }
})

test('redirects into this machine or a private network are refused, and so are endless redirects', async () => {
  const s = await site({
    '/to-loopback': (res) => res.writeHead(302, { location: 'http://127.0.0.1/' }).end(),
    '/to-metadata': (res) => res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' }).end(),
    '/to-private-name': (res) => res.writeHead(302, { location: 'http://inside.test/' }).end(),
    '/to-file': (res) => res.writeHead(302, { location: 'file:///etc/passwd' }).end(),
    '/loop': (res) => res.writeHead(302, { location: '/loop' }).end(),
  })
  try {
    for (const p of ['/to-loopback', '/to-metadata', '/to-private-name', '/to-file']) await assert.rejects(s.fetch(p), code('SOURCE_FETCH_REFUSED'), p)
    await assert.rejects(s.fetch('/loop'), code('SOURCE_FETCH_FAILED'))
  } finally {
    s.close()
  }
})

test('types the assistant cannot read, missing pages and oversized bodies are refused', async () => {
  const s = await site({
    '/image': (res) => res.writeHead(200, { 'content-type': 'image/png' }).end('x'),
    '/huge': (res) => res.writeHead(200, { 'content-type': 'application/pdf', 'content-length': String(30 * 1024 * 1024) }).end(),
  })
  try {
    await assert.rejects(s.fetch('/image'), code('SOURCE_UNSUPPORTED'))
    await assert.rejects(s.fetch('/huge'), code('SOURCE_TOO_BIG'))
    await assert.rejects(s.fetch('/missing'), code('SOURCE_FETCH_FAILED'))
  } finally {
    s.close()
  }
})

test("a PDF's text is read page by page; one with no text layer is refused", async () => {
  const pages = await extractText(pdf(['Adoption guide', 'Applications close on March 1.']), 'application/pdf', 'guide.pdf')
  assert.equal(pages.length, 1)
  assert.match(pages[0]!, /Adoption guide/)
  assert.match(pages[0]!, /Applications close on March 1\./)
  await assert.rejects(extractText(pdf([]), 'application/pdf', 'scan.pdf'), code('SOURCE_NO_TEXT'))
})

test('a file is read as what its bytes say it is, not what it claims', async () => {
  assert.equal(sniff(pdf(['x']), 'text/plain', 'notes.txt'), 'pdf')
  assert.equal(sniff(new TextEncoder().encode('PK\u0003\u0004rest'), 'text/plain', 'notes.txt'), null)
  assert.equal(sniff(new TextEncoder().encode('MZ\u0090'), 'application/octet-stream', 'tool.exe'), null)
  await assert.rejects(extractText(new Uint8Array([0xff, 0xfe, 0xfd]), 'text/plain', 'bad.txt'), code('SOURCE_UNREADABLE'))
  assert.deepEqual(await extractText(new TextEncoder().encode('Line one\r\n\r\n\r\n\r\nLine two\u0007'), 'text/markdown', 'a.md'), ['Line one\n\nLine two'])
})

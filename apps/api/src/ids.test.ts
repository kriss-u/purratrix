import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { idCodec, mapDocBucketIds, parseIdKeys } from './ids.ts'

const hex = () => randomBytes(32).toString('hex')
const v7 = '019b1a2c-3d4e-7f00-8abc-0123456789ab'

test('round trip for v4 and v7, same input gives the same public id', () => {
  const { encode, decode } = idCodec(parseIdKeys(`1:${hex()}`))
  for (const id of [randomUUID(), v7]) {
    const pub = encode(id)
    assert.match(pub, /^1[A-Za-z0-9_-]{22}$/)
    assert.equal(encode(id), pub)
    assert.equal(decode(pub), id)
    assert.ok(!pub.includes(id.slice(0, 8)), 'no plaintext prefix leaks')
  }
})

test('ids that are close in time look unrelated', () => {
  const { encode } = idCodec(parseIdKeys(`1:${hex()}`))
  const a = encode('019b1a2c-3d4e-7f00-8abc-0123456789ab')
  const b = encode('019b1a2c-3d4e-7f00-8abc-0123456789ac')
  let same = 0
  for (let i = 0; i < a.length; i++) if (a[i] === b[i]) same++
  assert.ok(same < 8, `${same} characters in common`)
})

test('malformed ids do not decode, and a forged one never decodes to the real row', () => {
  const { encode, decode } = idCodec(parseIdKeys(`1:${hex()}`))
  const other = idCodec(parseIdKeys(`1:${hex()}`))
  const pub = encode(v7)
  // Wrong shape, unknown key version, or a raw UUID: always refused.
  for (const bad of ['2' + pub.slice(1), pub.slice(0, -1), v7, '', 'x'.repeat(23)]) assert.equal(decode(bad), null, bad)
  // A changed character or another deployment's key decrypts to noise. That is usually refused, but about 1 in 32 noise blocks look like a
  // UUID by chance, so the guarantee is only that it is never the row the id was made from.
  const flipped = pub.slice(0, 5) + (pub[5] === 'A' ? 'B' : 'A') + pub.slice(6)
  for (const forged of [flipped, other.encode(v7)]) assert.notEqual(decode(forged), v7, forged)
  let accepted = 0
  for (let i = 0; i < 2000; i++) if (decode('1' + randomBytes(16).toString('base64url')) !== null) accepted++
  assert.ok(accepted < 2000 / 32 * 2, `${accepted} of 2000 random ids looked valid`)
  assert.throws(() => encode('not-a-uuid'))
})

test('a new key in front keeps old ids working', () => {
  const oldKey = hex()
  const before = idCodec(parseIdKeys(`1:${oldKey}`))
  const after = idCodec(parseIdKeys(`2:${hex()},1:${oldKey}`))
  const oldPub = before.encode(v7)
  assert.equal(after.decode(oldPub), v7)
  assert.ok(after.encode(v7).startsWith('2'))
  assert.equal(after.decode(after.encode(v7)), v7)
})

test('bad key settings are refused', () => {
  assert.throws(() => parseIdKeys(''))
  assert.throws(() => parseIdKeys('1:abcd'))
  assert.throws(() => parseIdKeys(`1:${hex()},1:${hex()}`))
})

test('bucket links in documents are mapped, nothing else is touched', () => {
  const doc = { schemaVersion: 1, nodes: [{ id: 'n1', ref: { bucketId: 'a', nodeId: 'x' } }, { id: 'n2' }], edges: [{ id: 'e1', ref: { bucketId: 'a', edgeId: 'y' } }], stages: [] }
  assert.deepEqual(mapDocBucketIds(doc, (id) => id.toUpperCase()), {
    schemaVersion: 1,
    nodes: [{ id: 'n1', ref: { bucketId: 'A', nodeId: 'x' } }, { id: 'n2' }],
    edges: [{ id: 'e1', ref: { bucketId: 'A', edgeId: 'y' } }],
    stages: [],
  })
  assert.equal(mapDocBucketIds(null, String), null)
})

test('raw UUIDs in JSON are withheld with their paths, authored text that merely contains one is not', async () => {
  const { withholdRawIds } = await import('./ids.ts')
  const clean = { nodes: [{ id: 'nabc1234', links: [{ url: `https://forms.example/${v7}/apply` }] }], n: 3, ok: true, none: null }
  let reported: string[] | undefined
  assert.equal(withholdRawIds(clean, (p) => (reported = p)), clean, 'nothing found: same object back, no copy')
  assert.equal(reported, undefined)
  const leaky = { edges: [{ id: 'e1', ref: { bucketId: v7, edgeId: 'x' } }], meta: { owner: v7.toUpperCase() } }
  const out = withholdRawIds(leaky, (p) => (reported = p))
  assert.deepEqual(reported, ['edges[0].ref.bucketId', 'meta.owner'])
  assert.deepEqual(out, { edges: [{ id: 'e1', ref: { bucketId: null, edgeId: 'x' } }], meta: { owner: null } })
  assert.equal(leaky.edges[0]!.ref.bucketId, v7, 'the original is not modified')
})

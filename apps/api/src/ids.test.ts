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

test('forged, mistyped and foreign ids do not decode', () => {
  const { encode, decode } = idCodec(parseIdKeys(`1:${hex()}`))
  const other = idCodec(parseIdKeys(`1:${hex()}`))
  const pub = encode(v7)
  const flipped = pub.slice(0, 5) + (pub[5] === 'A' ? 'B' : 'A') + pub.slice(6)
  for (const bad of [flipped, other.encode(v7), '2' + pub.slice(1), pub.slice(0, -1), v7, '', 'x'.repeat(23)]) assert.equal(decode(bad), null, bad)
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

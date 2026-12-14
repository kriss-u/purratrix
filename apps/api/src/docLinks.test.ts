import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mergeLinks, splitLinks } from './docLinks.ts'

const B1 = '0192e4a0-0000-7000-8000-000000000001'
const B2 = '0192e4a0-0000-7000-8000-000000000002'
const doc = {
  version: 1,
  nodes: [
    { id: 'a', typeKey: 'step', ref: { bucketId: B1, nodeId: 'm1' } },
    { id: 'a/x', typeKey: 'step', ref: { bucketId: B1, nodeId: 'm2', anchorId: 'a' } },
    { id: 'own', typeKey: 'step' },
  ],
  edges: [
    { id: 'e1', source: 'a', target: 'own', ref: { bucketId: B2, edgeId: 'me' } },
    { id: 'e2', source: 'own', target: 'a' },
  ],
}

test('storing a document takes every bucket id out of it, and reading it back puts them all back', () => {
  const { doc: stored, links } = splitLinks(doc)
  assert.equal(JSON.stringify(stored).includes(B1) || JSON.stringify(stored).includes(B2), false)
  assert.deepEqual(stored.nodes[1]!.ref, { nodeId: 'm2', anchorId: 'a' })
  assert.deepEqual(links, [
    { elementKind: 'node', elementId: 'a', bucketId: B1 },
    { elementKind: 'node', elementId: 'a/x', bucketId: B1 },
    { elementKind: 'edge', elementId: 'e1', bucketId: B2 },
  ])
  assert.deepEqual(mergeLinks(stored, links), doc)
})

test('a document without links is stored as it is', () => {
  const plain = { version: 1, nodes: [{ id: 'n' }], edges: [] }
  const { doc: stored, links } = splitLinks(plain)
  assert.equal(stored, plain)
  assert.deepEqual(links, [])
  assert.equal(mergeLinks(stored, []), plain)
})

test('a node and a connector with the same id keep their own links', () => {
  const both = { nodes: [{ id: 'x', ref: { bucketId: B1, nodeId: 'n' } }], edges: [{ id: 'x', ref: { bucketId: B2, edgeId: 'e' } }] }
  const { doc: stored, links } = splitLinks(both)
  assert.deepEqual(mergeLinks(stored, links), both)
})

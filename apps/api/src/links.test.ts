import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileRoadmap, parseRoadmapDoc, resolveRefs, type BucketInput, type RoadmapDocT } from '@purratrix/graph-core'

const step = (id: string, title: string, x: number, y: number, extra: Record<string, unknown> = {}) => ({
  source: 'inline' as const, id, typeKey: 'mandatory', x, y, w: 160, h: 32, content: { title, details: `${title} details`, links: [], condition: [], rule: null }, ...extra,
})
const doc = (nodes: unknown[], edges: unknown[] = [], extra: Record<string, unknown> = {}): RoadmapDocT =>
  parseRoadmapDoc({ schemaVersion: 1, rootNodeId: 'r', stages: [], nodes, edges, ...extra })

// A bucket with a group item "English" (group g holding toefl and ielts, joined by one connector) and a single step.
const bucketDoc = doc(
  [step('g', 'English proficiency', 100, 100, { typeKey: 'subroadmap_group', w: 300, h: 200 }), step('toefl', 'TOEFL', 120, 150, { parentId: 'g' }), step('ielts', 'IELTS', 120, 210, { parentId: 'g' }), step('i20', 'Obtain I-20', 500, 100)],
  [{ id: 'e1', source: 'toefl', target: 'ielts', connectorKey: 'route', via: [{ x: 200, y: 180 }] }],
  { items: [{ id: 'eng', name: 'English', rootId: 'g' }, { id: 'i20', name: 'I-20', rootId: 'i20' }] },
)
const content = (n: { source: string } | undefined) => (n as unknown as { content: { title: string; details: string; deadline?: unknown } }).content
const buckets = new Map<string, BucketInput>([['b', { id: 'b', title: 'International', doc: bucketDoc }]])
const inst = (id: string, nodeId: string, x: number, y: number, extra: Record<string, unknown> = {}) => step(id, 'cached', x, y, { ref: { bucketId: 'b', nodeId, ...(extra.anchorId ? { anchorId: extra.anchorId } : {}) }, ...extra, anchorId: undefined })

test('a document with no links is returned untouched', () => {
  const d = doc([step('r', 'Start', 0, 0)])
  assert.equal(resolveRefs(d, buckets).doc, d)
})

test('an instance reads what it does not override, and keeps what it does', () => {
  const d = doc([step('r', 'Start', 0, 0), inst('i', 'i20', 40, 40, { overrides: ['deadline'], content: { title: 'cached', details: 'old', links: [], condition: [], rule: null, deadline: { type: 'regular' } } })])
  const { doc: out } = resolveRefs(d, buckets)
  const n = out.nodes.find((x) => x.id === 'i')!
  assert.equal(content(n).title, 'Obtain I-20')
  assert.equal(content(n).details, 'Obtain I-20 details')
  assert.deepEqual(content(n).deadline, { type: 'regular' })
  assert.equal(n.x, 40, 'a lone instance keeps its own place')
})

test('an empty override is a real value, not "inherit"', () => {
  const d = doc([step('r', 'Start', 0, 0), inst('i', 'i20', 0, 0, { overrides: ['details'], content: { title: 'x', details: '', links: [], condition: [], rule: null } })])
  const n = resolveRefs(d, buckets).doc.nodes.find((x) => x.id === 'i')!
  assert.equal(content(n).details, '')
})

test('an imported group follows the master layout from wherever its root is put, and gains new steps', () => {
  const imported = doc([
    step('r', 'Start', 0, 0),
    inst('A', 'g', 1000, 500),
    inst('A/toefl', 'toefl', 0, 0, { parentId: 'A', anchorId: 'A' }),
  ].map((n) => n), [])
  // give the child its anchor (the helper above drops it from the extra spread)
  ;(imported.nodes[2] as { ref: { anchorId?: string } }).ref.anchorId = 'A'
  const { doc: out } = resolveRefs(imported, buckets)
  const toefl = out.nodes.find((x) => x.id === 'A/toefl')!
  assert.equal(toefl.x, 1000 + (120 - 100))
  assert.equal(toefl.y, 500 + (150 - 100))
  const ielts = out.nodes.find((x) => x.id === 'A/ielts')
  assert.ok(ielts, 'the step the roadmap did not have yet is added')
  assert.equal(ielts!.parentId, 'A')
  const edge = out.edges.find((e) => e.ref?.edgeId === 'e1')!
  assert.equal(edge.source, 'A/toefl')
  assert.equal(edge.target, 'A/ielts')
  assert.deepEqual(edge.via, [{ x: 1100, y: 580 }])
})

test('a step the author removed does not come back', () => {
  const imported = doc([step('r', 'Start', 0, 0), inst('A', 'g', 0, 0)], [], { hiddenRefs: ['A/ielts', 'A/toefl'] })
  const { doc: out } = resolveRefs(imported, buckets)
  assert.equal(out.nodes.length, 2)
})

test('a missing master is reported and the instance keeps its values', () => {
  const d = doc([step('r', 'Start', 0, 0), inst('i', 'gone', 5, 5)])
  const { doc: out, issues } = resolveRefs(d, buckets)
  assert.equal(issues[0]?.kind, 'ref_missing')
  const n = out.nodes.find((x) => x.id === 'i')!
  assert.equal(content(n).title, 'cached')
})

test('instances of instances work to four levels and a loop is reported', () => {
  const mk = (title: string, from?: string) => doc([step('m', title, 0, 0, from ? { ref: { bucketId: from, nodeId: 'm' } } : {})])
  const chain = new Map<string, BucketInput>([
    ['b1', { id: 'b1', title: 'one', doc: mk('Base') }],
    ['b2', { id: 'b2', title: 'two', doc: mk('x', 'b1') }],
    ['b3', { id: 'b3', title: 'three', doc: mk('x', 'b2') }],
    ['b4', { id: 'b4', title: 'four', doc: mk('x', 'b3') }],
  ])
  const top = (b: string) => doc([step('r', 'Start', 0, 0), step('i', 'cached', 0, 0, { ref: { bucketId: b, nodeId: 'm' } })])
  const get = (b: string) => resolveRefs(top(b), chain)
  const four = get('b4')
  assert.equal(four.issues.length, 0)
  assert.equal(content(four.doc.nodes[1]).title, 'Base')
  const five = new Map(chain).set('b5', { id: 'b5', title: 'five', doc: mk('x', 'b4') })
  assert.equal(resolveRefs(top('b5'), five).issues[0]?.kind, 'ref_too_deep')
  const loop = new Map<string, BucketInput>([['a', { id: 'a', title: 'a', doc: mk('x', 'c') }], ['c', { id: 'c', title: 'c', doc: mk('x', 'a') }]])
  assert.equal(resolveRefs(top('a'), loop).issues.some((i) => i.kind === 'ref_cycle'), true)
})

test('the compiler applies links', () => {
  const d = doc([step('r', 'Start', 0, 0), inst('i', 'i20', 300, 0)], [{ id: 'e', source: 'r', target: 'i', connectorKey: 'route' }])
  const { graph } = compileRoadmap(d, { termDates: {}, buckets })
  assert.equal(graph.nodes.find((n) => n.id === 'i')?.title, 'Obtain I-20')
})

import { detach, hideMember, importItem, ownLayout, resetField, trackOverrides } from '@purratrix/graph-core'
const ids = () => { let i = 0; return () => `n${++i}` }

test('importing an item makes linked copies of every member and connector', () => {
  const r = importItem({ bucketId: 'b', master: bucketDoc, itemId: 'eng', at: { x: 1000, y: 500 }, newId: ids() })!
  assert.deepEqual(r.nodes.map((n) => n.id), ['n1', 'n1/toefl', 'n1/ielts'])
  assert.equal(r.nodes[0]!.x, 1000)
  assert.equal(r.nodes[1]!.x, 1020)
  assert.equal(r.nodes[1]!.parentId, 'n1')
  assert.deepEqual(r.nodes[1]!.ref, { bucketId: 'b', nodeId: 'toefl', anchorId: 'n1' })
  assert.equal(r.edges[0]!.source, 'n1/toefl')
  assert.deepEqual(r.edges[0]!.ref, { bucketId: 'b', edgeId: 'e1' })
  assert.equal(importItem({ bucketId: 'b', master: bucketDoc, itemId: 'nope', at: { x: 0, y: 0 }, newId: ids() }), null)
})

const imported = () => {
  const r = importItem({ bucketId: 'b', master: bucketDoc, itemId: 'eng', at: { x: 1000, y: 500 }, newId: ids() })!
  return doc([step('r', 'Start', 0, 0), ...r.nodes], r.edges)
}
const edit = (d: RoadmapDocT, id: string, f: (n: any) => any) => ({ ...d, nodes: d.nodes.map((n) => (n.id === id ? f(n) : n)) }) as RoadmapDocT

test('editing a linked step marks that field as the roadmap\'s own', () => {
  const prev = resolveRefs(imported(), buckets).doc
  const next = trackOverrides(prev, edit(prev, 'n1/toefl', (n) => ({ ...n, content: { ...n.content, title: 'TOEFL iBT' } })))
  const n = next.nodes.find((x) => x.id === 'n1/toefl') as any
  assert.deepEqual(n.overrides, ['title'])
  const again = resolveRefs(next, buckets).doc.nodes.find((x) => x.id === 'n1/toefl') as any
  assert.equal(again.content.title, 'TOEFL iBT')
  assert.equal(again.content.details, 'TOEFL details', 'what was not changed still follows the master')
  const reset = resolveRefs(resetField(next, { node: 'n1/toefl' }, 'title'), buckets).doc.nodes.find((x) => x.id === 'n1/toefl') as any
  assert.equal(reset.content.title, 'TOEFL')
})

test('moving the root moves the item and keeps it linked; moving a member makes the layout the roadmap\'s own', () => {
  const prev = resolveRefs(imported(), buckets).doc
  const moved = { ...prev, nodes: prev.nodes.map((n) => (n.id === 'n1' || n.id.startsWith('n1/') ? { ...n, x: n.x + 50, y: n.y + 10 } : n)) } as RoadmapDocT
  const afterMove = trackOverrides(prev, moved)
  assert.deepEqual((afterMove.nodes.find((x) => x.id === 'n1/toefl') as any).overrides, [])
  const one = trackOverrides(prev, edit(prev, 'n1/ielts', (n) => ({ ...n, x: n.x + 7 })))
  for (const id of ['n1/toefl', 'n1/ielts']) assert.ok((one.nodes.find((x) => x.id === id) as any).overrides.includes('x'), `${id} keeps its place now`)
  const master = { ...bucketDoc, nodes: bucketDoc.nodes.map((n) => (n.id === 'toefl' ? { ...n, x: 999 } : n)) } as RoadmapDocT
  const still = resolveRefs(one, new Map([['b', { id: 'b', title: 'x', doc: master }]])).doc.nodes.find((x) => x.id === 'n1/toefl')!
  assert.equal(still.x, 1020, 'a master move no longer moves it')
})

test('detach keeps the values and cuts the whole item from its root', () => {
  const d = imported()
  const resolved = resolveRefs(d, buckets).doc
  const out = detach(d, resolved, 'n1')
  assert.ok(out.nodes.every((n) => !('ref' in n) || !(n as any).ref))
  assert.ok(out.edges.every((e) => !e.ref))
  assert.equal(((out.nodes.find((x) => x.id === 'n1/toefl') as any).content.title), 'TOEFL')
  const one = detach(d, resolved, 'n1/toefl')
  assert.ok((one.nodes.find((x) => x.id === 'n1/toefl') as any).ref === undefined)
  assert.ok((one.nodes.find((x) => x.id === 'n1/ielts') as any).ref)
})

test('a removed member stays gone', () => {
  const out = hideMember(resolveRefs(imported(), buckets).doc, 'n1/ielts')
  assert.equal(out.nodes.some((n) => n.id === 'n1/ielts'), false)
  assert.equal(resolveRefs(out, buckets).doc.nodes.some((n) => n.id === 'n1/ielts'), false)
})

test('own layout can be claimed for a whole item', () => {
  const d = ownLayout(imported(), 'n1')
  assert.ok((d.nodes.find((x) => x.id === 'n1/toefl') as any).overrides.includes('y'))
  assert.ok(d.edges[0]!.overrides!.includes('via'))
})

import { itemFromSelection } from '@purratrix/graph-core'
test('an item can be made from a selection', () => {
  let i = 0
  const group = itemFromSelection(bucketDoc, ['g'], '', () => `i${++i}`)!
  assert.deepEqual({ rootId: group.rootId, name: group.name, memberIds: group.memberIds }, { rootId: 'g', name: 'English proficiency', memberIds: undefined })
  const pair = itemFromSelection(bucketDoc, ['toefl', 'ielts'], 'Two tests', () => `i${++i}`)!
  assert.equal(pair.rootId, 'toefl')
  assert.deepEqual(pair.memberIds, ['toefl', 'ielts'])
  assert.equal(itemFromSelection(bucketDoc, ['nope'], '', () => 'x'), null)
})

test('a published graph has the edges copied in from a bucket, but no link to the bucket or its id', async () => {
  const { randomUUID } = await import('node:crypto')
  const bucketId = randomUUID()
  const linked = new Map<string, BucketInput>([[bucketId, { id: bucketId, title: 'International', doc: bucketDoc }]])
  const d = doc([step('r', 'Start', 0, 0), step('a', 'cached', 300, 0, { typeKey: 'subroadmap_group', w: 300, h: 200, ref: { bucketId, nodeId: 'g' } })], [{ id: 'e', source: 'r', target: 'a', connectorKey: 'route' }])
  assert.ok(resolveRefs(d, linked).doc.edges.some((e) => e.ref?.bucketId === bucketId), 'linking copies the bucket edge in with its link')
  const { graph } = compileRoadmap(d, { termDates: {}, buckets: linked })
  const copied = graph.edges.find((e) => e.id === 'a/e1')
  assert.deepEqual(copied && { source: copied.source, target: copied.target, bends: copied.via?.length }, { source: 'a/toefl', target: 'a/ielts', bends: 1 })
  assert.ok(!JSON.stringify(graph).includes(bucketId), 'readers must not receive the bucket id')
  assert.ok(graph.edges.every((e) => !('ref' in e) && !('overrides' in e)))
})

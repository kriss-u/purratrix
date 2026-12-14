import assert from 'node:assert/strict'
import test from 'node:test'
import type { NodeSpec } from './render/types.ts'
import { RoadmapOutline, outlineCitations, outlineToDoc } from './outline.ts'
import { parseRoadmapDoc } from './schema.ts'

const spec = (key: string, shape = 'rounded_box') => ({ key, name: key, shape, fill: '#FFFFFF', border: '#000000', borderWidth: 2, radius: 8, text: '#000000', weight: 500, icon: null, group: 'tasks', order: 0 }) as unknown as NodeSpec
const specs = { key_step: spec('key_step'), milestone: spec('milestone'), mandatory: spec('mandatory'), optional: spec('optional'), group_box: spec('group_box', 'group') }

const answer = {
  steps: [
    { stage: 'Apply', title: 'Send your application', sources: [{ source: 1, page: 2, quote: 'Apply online' }], tasks: [{ title: 'Proof of address', type: 'mandatory', sources: [{ source: 1, page: 3 }] }] },
    { title: 'Home visit', deadline: 'home_visit', imported: { bucketId: 'x', master: {}, itemId: 'y' }, script: '<b>' },
    { stage: 'Adopt', title: 'Collect your cat', tasks: [{ title: 'Bring a carrier', type: 'optional' }] },
  ],
  goal: { title: 'Welcome home!' },
  publish: true,
}

test("parsing a model's outline keeps only what an outline can hold", () => {
  const parsed = RoadmapOutline.parse(answer)
  assert.equal('publish' in parsed, false)
  assert.equal('imported' in parsed.steps[1]!, false)
  assert.equal('script' in parsed.steps[1]!, false)
})

test('an outline with no steps, or a blank title, is refused', () => {
  assert.equal(RoadmapOutline.safeParse({ steps: [], goal: { title: 'Done' } }).success, false)
  assert.equal(RoadmapOutline.safeParse({ steps: [{ title: '   ' }], goal: { title: 'Done' } }).success, false)
})

test('an outline becomes a valid document with a route, task groups and stages', () => {
  const doc = parseRoadmapDoc(outlineToDoc({ id: 'run1', ...RoadmapOutline.parse(answer) }, specs, {}))
  const ids = doc.nodes.map((n) => n.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(doc.rootNodeId, 'run1-s1')
  assert.deepEqual(doc.nodes.filter((n) => n.typeKey === 'key_step').map((n) => n.content.title), ['Send your application', 'Home visit', 'Collect your cat'])
  assert.equal(doc.edges.filter((e) => e.connectorKey === 'route').length, 3)
  assert.deepEqual(doc.stages.map((s) => s.label), ['Apply', 'Adopt'])
  assert.deepEqual(doc.nodes.find((n) => n.id === 'run1-s2')!.content.deadline, { type: 'home_visit' })
})

test('citations name nodes the document has', () => {
  const outline = { id: 'run1', ...RoadmapOutline.parse(answer) }
  const doc = outlineToDoc(outline, specs, {})
  const cites = outlineCitations(outline)
  assert.deepEqual(cites.map((c) => c.nodeId), ['run1-s1', 'run1-g1-t1'])
  for (const c of cites) assert.ok(doc.nodes.some((n) => n.id === c.nodeId), c.nodeId)
  assert.deepEqual(cites[0]!.cite, { source: 1, page: 2, quote: 'Apply online' })
})

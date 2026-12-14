import assert from 'node:assert/strict'
import test from 'node:test'
import { parseRoadmapDoc, type RoadmapDocT } from '../schema.ts'
import type { Registry } from '../render/types.ts'
import { formatDoc } from './formatDoc.ts'
import { docToFlow, flowToDoc } from './convert/index.ts'

const registry = {
  nodes: {
    key_step: { key: 'key_step', name: 'Main step', shape: 'rounded_box', fill: '#FDE047', border: '#000000', borderWidth: 2, radius: 8, text: '#000000', weight: 600, icon: null, group: 'main_route', order: 0 },
    mandatory: { key: 'mandatory', name: 'Required', shape: 'rounded_box', fill: '#FCE7F3', border: '#BE185D', borderWidth: 2, radius: 6, text: '#831843', weight: 600, icon: null, group: 'tasks', order: 0 },
    group_box: { key: 'group_box', name: 'Task group', shape: 'group', fill: '#FFFFFF', border: '#D4D4D8', borderWidth: 1, radius: 14, text: '#000000', weight: 400, icon: null, group: 'grouping', order: 0 },
  },
  connectors: {
    route: { key: 'route', name: 'Route', color: '#2563EB', width: 4, dash: null },
    dotted: { key: 'dotted', name: 'Dotted', color: '#18181B', width: 2, dash: '2 6' },
    lead: { key: 'lead', name: 'Start / end line', color: '#2563EB', width: 3, dash: '8 7' },
  },
  deadlineTypes: {},
  periods: {},
  attributes: {},
} as unknown as Registry

const node = (id: string, typeKey: string, title: string, x: number, y: number, extra: Record<string, unknown> = {}) => ({
  source: 'inline', id, typeKey, x, y, w: 160, h: 32, autoFit: true, content: { title, details: '', links: [], condition: [], rule: null }, ...extra,
})

/** Five steps on a route, the second with a group of two tasks, all piled up near the origin as a careless draft would be. */
function messyDoc(): RoadmapDocT {
  const steps = ['Apply', 'Meet the cat', 'Home visit', 'Sign the papers', 'Take your cat home'].map((t, i) => node(`s${i + 1}`, 'key_step', t, i * 7, i * 5))
  return parseRoadmapDoc({
    schemaVersion: 1,
    rootNodeId: 's1',
    density: 'compact',
    snap: true,
    stages: [],
    nodes: [
      ...steps,
      node('g', 'group_box', '', 20, 20, { w: 200, h: 120 }),
      node('t1', 'mandatory', 'Bring photo ID', 30, 30, { parentId: 'g' }),
      node('t2', 'mandatory', 'Read the care guide', 30, 40, { parentId: 'g' }),
    ],
    edges: [
      ...[1, 2, 3, 4].map((i) => ({ id: `r${i}`, source: `s${i}`, target: `s${i + 1}`, connectorKey: 'route' })),
      { id: 'd1', source: 's2', target: 'g', connectorKey: 'dotted' },
    ],
  })
}

type Box = { id: string; x: number; y: number; w: number; h: number }
const topLevel = (doc: RoadmapDocT): Box[] => doc.nodes.filter((n) => !n.parentId).map((n) => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: n.h }))
const overlaps = (boxes: Box[]) =>
  boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map((b) => `${a.id}/${b.id}`))
const at = (doc: RoadmapDocT, id: string) => {
  const n = doc.nodes.find((x) => x.id === id)!
  return { x: n.x, y: n.y }
}

test('a full format lays out a piled-up draft with nothing overlapping', () => {
  const doc = messyDoc()
  assert.notDeepEqual(overlaps(topLevel(doc)), [])
  const out = formatDoc(doc, registry, { mode: 'full' })
  assert.deepEqual(overlaps(topLevel(out)), [])
  assert.deepEqual(out.nodes.map((n) => n.id).sort(), doc.nodes.map((n) => n.id).sort())
  assert.deepEqual(out.nodes.map((n) => n.content.title).sort(), doc.nodes.map((n) => n.content.title).sort())
  assert.deepEqual(out.edges.map((e) => e.id).sort(), doc.edges.map((e) => e.id).sort())
})

test("formatting keeps the roadmap's own toolbar choices", () => {
  const out = formatDoc(messyDoc(), registry, { mode: 'full' })
  assert.equal(out.density, 'compact')
  assert.equal(out.snap, true)
})

test('placing a new step keeps it where it was put and moves its neighbours out of the way', () => {
  const laid = formatDoc(messyDoc(), registry, { mode: 'full' })
  const s3 = at(laid, 's3')
  const added = parseRoadmapDoc({ ...laid, nodes: [...laid.nodes, node('new', 'key_step', 'Pay the fee', s3.x + 10, s3.y + 10)] })
  assert.notDeepEqual(overlaps(topLevel(added)), [])
  const out = formatDoc(added, registry, { mode: 'place', ids: ['new'] })
  assert.deepEqual(at(out, 'new'), { x: s3.x + 10, y: s3.y + 10 })
  assert.deepEqual(overlaps(topLevel(out)), [])
})

test('placing nothing new leaves a laid-out roadmap where it is', () => {
  const laid = formatDoc(messyDoc(), registry, { mode: 'full' })
  const out = formatDoc(laid, registry, { mode: 'place', ids: ['not-a-step'] })
  assert.deepEqual(out.nodes.map((n) => [n.id, n.x, n.y, n.w, n.h]), laid.nodes.map((n) => [n.id, n.x, n.y, n.w, n.h]))
})

test('a document survives the trip to canvas nodes and back', () => {
  const laid = formatDoc(messyDoc(), registry, { mode: 'full' })
  const flow = docToFlow(laid, registry)
  assert.deepEqual(flowToDoc(flow.nodes, flow.edges, laid, { density: laid.density, snap: laid.snap }), laid)
})

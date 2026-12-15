import assert from 'node:assert/strict'
import test from 'node:test'
import { compileRoadmap } from './compile.ts'
import { formatDoc } from './format/formatDoc.ts'
import { outlineToDoc } from './outline.ts'
import type { Registry } from './render/types.ts'
import { addStep, addTask, describeDoc, docChanges, EditError, moveStep, removeStep, removeTask, routeSteps, setStage, updateItem, type EditContext } from './revise.ts'
import { parseRoadmapDoc, type RoadmapDocT } from './schema.ts'

const box = (key: string, group: string) => ({ key, name: key, shape: 'rounded_box', fill: '#FFFFFF', border: '#000000', borderWidth: 2, radius: 8, text: '#000000', weight: 600, icon: null, group, order: 0 })
const registry = {
  nodes: { key_step: box('key_step', 'main_route'), mandatory: box('mandatory', 'tasks'), optional: box('optional', 'tasks'), milestone: box('milestone', 'notes'), group_box: { ...box('group_box', 'grouping'), shape: 'group' } },
  connectors: {
    route: { key: 'route', name: 'Route', color: '#2563EB', width: 4, dash: null },
    dotted: { key: 'dotted', name: 'Dotted', color: '#18181B', width: 2, dash: '2 6' },
    lead: { key: 'lead', name: 'Lead', color: '#2563EB', width: 3, dash: '8 7' },
  },
  deadlineTypes: {},
  periods: {},
  attributes: {},
} as unknown as Registry

let counter = 0
const ctx: EditContext = { specs: registry.nodes, attributes: {}, newId: () => `n${++counter}` }

function start(): RoadmapDocT {
  return outlineToDoc(
    {
      id: 'p',
      steps: [
        { title: 'Apply', stage: 'Before', tasks: [{ title: 'Send transcripts', type: 'mandatory' }] },
        { title: 'Pass the qualifier', stage: 'Exams' },
        { title: 'Defend the proposal' },
      ],
      goal: { title: 'Graduate' },
    },
    registry.nodes,
    {},
  )
}

/** The document is still valid, compiles, and its route visits every step once, from the first to the goal, with one start line and one end line. */
function sound(doc: RoadmapDocT) {
  const parsed = parseRoadmapDoc(JSON.parse(JSON.stringify(doc)))
  const compiled = compileRoadmap(parsed, { knownTypes: new Set(Object.keys(registry.nodes)) })
  // A deadline of a kind this test registry doesn't define is fine; anything else (a step cut off, no start or end) is not.
  assert.deepEqual(compiled.issues.filter((i) => i.kind !== 'deadline_unresolved'), [])
  const route = routeSteps(doc)
  const onRoute = doc.nodes.filter((n) => !n.parentId && n.typeKey !== 'group_box')
  assert.equal(route.length, onRoute.length, 'every step is on the one route')
  assert.equal(doc.nodes.filter((n) => n.startLine).map((n) => n.id).join(), route[0]!.id)
  assert.equal(doc.nodes.filter((n) => n.endLine).map((n) => n.id).join(), route.at(-1)!.id)
  const ids = new Set(doc.nodes.map((n) => n.id))
  for (const e of doc.edges) assert.ok(ids.has(e.source) && ids.has(e.target), `edge ${e.id} joins existing nodes`)
  for (const s of doc.stages) assert.ok(s.connectorId?.startsWith('lead:start:') ? ids.has(s.connectorId.slice(11)) : doc.edges.some((e) => e.id === s.connectorId), `stage ${s.label} is glued to something`)
  return route.map((n) => n.content.title)
}

const stageAt = (doc: RoadmapDocT, title: string) => {
  const id = doc.nodes.find((n) => n.content.title === title)!.id
  return doc.stages.filter((s) => s.connectorId === `lead:start:${id}` || doc.edges.some((e) => e.id === s.connectorId && e.target === id)).map((s) => s.label)
}

test('adding steps in the middle, first and last keeps one route and the stages where they were', () => {
  let doc = start()
  doc = addStep(doc, ctx, 'p-s1', { title: 'Take core courses' }).doc
  assert.deepEqual(sound(doc), ['Apply', 'Take core courses', 'Pass the qualifier', 'Defend the proposal', 'Graduate'])
  assert.deepEqual(stageAt(doc, 'Pass the qualifier'), ['Exams'], 'the next step keeps its stage')
  doc = addStep(doc, ctx, null, { title: 'Find an advisor', stage: 'Start' }).doc
  assert.deepEqual(sound(doc).slice(0, 2), ['Find an advisor', 'Apply'])
  assert.deepEqual(stageAt(doc, 'Find an advisor'), ['Start'])
  assert.deepEqual(stageAt(doc, 'Apply'), ['Before'], 'the old first step keeps its stage')
  doc = addStep(doc, ctx, 'p-goal', { title: 'Celebrate' }).doc
  assert.equal(sound(doc).at(-1), 'Celebrate')
})

test('removing and moving steps joins the route and takes the task groups along', () => {
  let doc = start()
  const removed = removeStep(doc, 'p-s1').doc
  assert.deepEqual(sound(removed), ['Pass the qualifier', 'Defend the proposal', 'Graduate'])
  assert.ok(!removed.nodes.some((n) => n.content.title === 'Send transcripts'), 'its tasks went too')
  assert.deepEqual(stageAt(removed, 'Pass the qualifier'), ['Exams'], 'the next step kept its own stage')
  assert.deepEqual(sound(removeStep(doc, 'p-goal').doc).at(-1), 'Defend the proposal')
  assert.throws(() => removeStep(removeStep(removeStep(removeStep(doc, 'p-s1').doc, 'p-s2').doc, 'p-s3').doc, 'p-goal'), EditError)

  doc = moveStep(doc, ctx, 'p-s1', 'p-s3').doc
  assert.deepEqual(sound(doc), ['Pass the qualifier', 'Defend the proposal', 'Apply', 'Graduate'])
  const step = doc.nodes.find((n) => n.id === 'p-s1')!
  const group = doc.nodes.find((n) => n.id === 'p-g1')!
  assert.ok(Math.abs(group.x - step.x) < 200, 'the task group moved with its step')
  assert.throws(() => moveStep(doc, ctx, 'p-s1', 'p-s1'), EditError)
})

test('tasks: added to an existing group or a new one, removed with an empty group', () => {
  let doc = start()
  const one = addTask(doc, ctx, 'p-s1', { title: 'Pay the fee', type: 'optional' })
  doc = one.doc
  assert.equal(doc.nodes.find((n) => n.id === one.id)!.parentId, 'p-g1')
  const two = addTask(doc, ctx, 'p-s2', { title: 'Book a room', type: 'mandatory' })
  doc = two.doc
  const group = doc.nodes.find((n) => n.id === two.doc.nodes.find((x) => x.id === two.id)!.parentId)!
  assert.equal(group.typeKey, 'group_box')
  assert.ok(doc.edges.some((e) => e.source === 'p-s2' && e.target === group.id && e.connectorKey === 'dotted'))
  sound(doc)
  doc = removeTask(doc, two.id!).doc
  assert.ok(!doc.nodes.some((n) => n.id === group.id), 'the empty group went')
  assert.ok(!doc.edges.some((e) => e.target === group.id))
  assert.throws(() => addTask(doc, ctx, 'p-s1', { title: 'x', type: 'key_step' }), EditError)
  assert.throws(() => removeTask(doc, 'p-s1'), EditError)
  sound(doc)
})

test('updating fields, stages, changes and the outline the model reads', () => {
  const before = start()
  let doc = updateItem(before, ctx, 'p-s2', { title: 'Pass the research qualifying examination', deadline: 'qual', when: [{ facet: 'entry', op: 'is', values: ['bs'] }] }).doc
  const s2 = doc.nodes.find((n) => n.id === 'p-s2')!
  assert.ok(s2.w > before.nodes.find((n) => n.id === 'p-s2')!.w, 'a longer title widens the step')
  assert.deepEqual(s2.content.deadline, { type: 'qual' })
  doc = updateItem(doc, ctx, 'p-s2', { deadline: '' }).doc
  assert.equal(doc.nodes.find((n) => n.id === 'p-s2')!.content.deadline, undefined)
  assert.throws(() => updateItem(doc, ctx, 'p-s2', { type: 'mandatory' }), EditError)
  doc = setStage(doc, ctx, 'p-s3', 'Research').doc
  assert.deepEqual(stageAt(doc, 'Defend the proposal'), ['Research'])
  doc = setStage(doc, ctx, 'p-s2', null).doc
  assert.deepEqual(stageAt(doc, 'Pass the research qualifying examination'), [])
  doc = addStep(removeStep(doc, 'p-s1').doc, ctx, 'p-s3', { title: 'Publish' }).doc
  sound(doc)

  const changes = docChanges(before, doc)
  assert.deepEqual(changes.changed, ['p-s2'])
  assert.equal(changes.added.length, 1)
  assert.deepEqual(changes.removed.map((r) => r.title).sort(), ['Apply', 'Send transcripts'])

  const text = describeDoc(doc, {})
  assert.match(text, /\[p-s2\] "Pass the research qualifying examination" \(key_step\); only for: .*entry is bs/)
  assert.match(text, /-- stage "Research" starts here --\n\d\. \[p-s3\]/)
  assert.doesNotMatch(text, /"x"|"y"|\d{3,}\.\d/, 'no coordinates')
})

test('placing what changed fits the new steps in without moving the others much', () => {
  const doc = start()
  const added = addStep(doc, ctx, 'p-s1', { title: 'Take core courses' })
  const placed = formatDoc(added.doc, registry, { mode: 'place', ids: added.touched })
  sound(placed)
  const a = placed.nodes.find((n) => n.id === added.id)!
  for (const n of placed.nodes.filter((x) => x.id !== a.id && !x.parentId && x.typeKey !== 'group_box')) {
    const overlap = a.x < n.x + n.w && n.x < a.x + a.w && a.y < n.y + n.h && n.y < a.y + a.h
    assert.ok(!overlap, `${a.content.title} does not sit on ${n.content.title}`)
  }
})

test('relative deadlines: set, swapped with a kind of deadline, shown to the model and counted as a change', () => {
  const before = start()
  let doc = updateItem(before, ctx, 'p-s3', { due: { amount: 6, unit: 'months', after: 'step', step: 'p-s2' } }).doc
  assert.deepEqual(doc.nodes.find((n) => n.id === 'p-s3')!.content.due, { amount: 6, unit: 'months', after: 'step', step: 'p-s2' })
  assert.match(describeDoc(doc, {}), /\[p-s3\] "Defend the proposal" \(key_step\); due: Within 6 months of finishing “Pass the qualifier” \[p-s2\]/)
  assert.deepEqual(docChanges(before, doc).changed, ['p-s3'])
  doc = updateItem(doc, ctx, 'p-s3', { deadline: 'proposal_due' }).doc
  assert.equal(doc.nodes.find((n) => n.id === 'p-s3')!.content.due, undefined, 'a kind of deadline replaces a relative one')
  doc = updateItem(doc, ctx, 'p-s3', { due: { amount: 2, unit: 'years', after: 'start' } }).doc
  assert.equal(doc.nodes.find((n) => n.id === 'p-s3')!.content.deadline, undefined, '... and the other way round')
  sound(doc)
})

test('a proposal that only moves a step or changes a stage still lists what changed', () => {
  const before = start()
  const label = (doc: RoadmapDocT) => (id: string) => doc.nodes.find((n) => n.id === id)!.content.title
  // Moving the last step to the front marks only that step, not the two whose neighbours changed.
  const moved = moveStep(before, ctx, 'p-s3', null).doc
  const m = docChanges(before, moved)
  assert.deepEqual(m.moved.map(label(moved)), ['Defend the proposal'])
  assert.deepEqual([m.added, m.changed, m.removed, m.stages], [[], [], [], []], 'a move is not reported as anything else')
  // Moving it back is no change at all.
  assert.deepEqual(docChanges(before, moveStep(moved, ctx, 'p-s3', 'p-s2').doc).moved, [])

  const renamed = setStage(before, ctx, 'p-s2', 'Qualifying').doc
  const added = setStage(renamed, ctx, 'p-s3', 'Research').doc
  const removed = setStage(added, ctx, 'p-s1', null).doc
  const s = docChanges(before, removed)
  assert.deepEqual(
    s.stages.map((c) => [c.change, c.label, c.was ?? null, c.at && label(c.change === 'removed' ? before : removed)(c.at)]).sort(),
    [
      ['added', 'Research', null, 'Defend the proposal'],
      ['removed', 'Before', null, 'Apply'],
      ['renamed', 'Qualifying', 'Exams', 'Pass the qualifier'],
    ],
  )
  assert.deepEqual([s.added, s.changed, s.moved], [[], [], []])

  // A step that is new isn't also "moved", even though everything after it shifts.
  const grown = addStep(before, ctx, null, { title: 'Read the handbook' }).doc
  assert.deepEqual(docChanges(before, grown).moved, [])
})

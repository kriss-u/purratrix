import assert from 'node:assert/strict'
import { test } from 'node:test'
import { audienceLabel, cleanAnswers, facetsUsed, leaveOutSteps, matchesCondition, routeOrder, stepsDone, stepsNotForMe, type Attributes, type CompiledGraph } from '@purratrix/graph-core'

// The three questions that used to be built in, now defined like any deployment's attributes.
const ATTRS: Attributes = {
  residency: {
    name: 'Residency',
    question: 'Are you a domestic or an international student?',
    noun: 'students',
    values: { domestic: 'Domestic', international: 'International' },
    statements: { domestic: 'I am a domestic student', international: 'I am an international student' },
  },
  gpa_highschool: { kind: 'number', min: 0, max: 6, placeholder: 'e.g. 3.4', name: 'High school GPA', question: 'What is your weighted high school GPA?', noun: 'High school GPA', values: {} },
  gpa_undergrad: { kind: 'number', min: 0, max: 6, placeholder: 'e.g. 3.4', name: 'Undergraduate GPA', question: 'What is your undergraduate GPA?', noun: 'Undergraduate GPA', values: {} },
}

const international = [{ facet: 'residency', op: 'is' as const, values: ['international'] }]
const notInternational = [{ facet: 'residency', op: 'isNot' as const, values: ['international'] }]

test('a step with no condition is for everyone', () => {
  assert.equal(matchesCondition([], { residency: 'domestic' }), true)
  assert.equal(matchesCondition(undefined, {}), true)
})

test('"is" and "isNot" clauses follow the answer', () => {
  assert.equal(matchesCondition(international, { residency: 'international' }), true)
  assert.equal(matchesCondition(international, { residency: 'domestic' }), false)
  assert.equal(matchesCondition(notInternational, { residency: 'domestic' }), true)
  assert.equal(matchesCondition(notInternational, { residency: 'international' }), false)
})

test('an unanswered facet never rules a step out', () => {
  assert.equal(matchesCondition(international, {}), true)
  assert.equal(matchesCondition(notInternational, {}), true)
})

test('facetsUsed lists only facets that some step depends on', () => {
  assert.deepEqual(facetsUsed([[], international, undefined], ATTRS), ['residency'])
  assert.deepEqual(facetsUsed([[], undefined], ATTRS), [])
})

test('cleanAnswers drops unknown facets, unknown values and non-strings', () => {
  assert.deepEqual(cleanAnswers({ residency: 'international', major: 'cs', other: 1 }, ATTRS), { residency: 'international' })
  assert.deepEqual(cleanAnswers({ residency: 'martian' }, ATTRS), {})
  assert.deepEqual(cleanAnswers(null, ATTRS), {})
})

const gpaUnder = [{ facet: 'gpa_highschool', op: 'lt' as const, values: ['3.5'] }]
const gpaFrom = [{ facet: 'gpa_highschool', op: 'gte' as const, values: ['3.5'] }]

test('a GPA condition compares the answer with its limit', () => {
  assert.equal(matchesCondition(gpaUnder, { gpa_highschool: '3.4' }), true)
  assert.equal(matchesCondition(gpaUnder, { gpa_highschool: '3.5' }), false)
  assert.equal(matchesCondition(gpaFrom, { gpa_highschool: '3.5' }), true)
  assert.equal(matchesCondition(gpaFrom, { gpa_highschool: '3.49' }), false)
  assert.equal(matchesCondition(gpaUnder, {}), true)
})

test('GPA conditions read as words', () => {
  assert.equal(audienceLabel(gpaUnder, ATTRS), 'High school GPA under 3.5')
  assert.equal(audienceLabel(gpaFrom, ATTRS), 'High school GPA 3.5 or higher')
})

test('cleanAnswers keeps a GPA only when it is a number in range', () => {
  assert.deepEqual(cleanAnswers({ gpa_highschool: '3.4' }, ATTRS), { gpa_highschool: '3.4' })
  assert.deepEqual(cleanAnswers({ gpa_highschool: ' 3.40 ' }, ATTRS), { gpa_highschool: '3.4' })
  assert.deepEqual(cleanAnswers({ gpa_highschool: 'abc' }, ATTRS), {})
  assert.deepEqual(cleanAnswers({ gpa_highschool: '' }, ATTRS), {})
  assert.deepEqual(cleanAnswers({ gpa_highschool: '9' }, ATTRS), {})
  assert.deepEqual(cleanAnswers({ gpa_highschool: '-1' }, ATTRS), {})
})

test('each level of study has its own GPA', () => {
  assert.deepEqual(cleanAnswers({ gpa_highschool: '3.9', gpa_undergrad: '3.1' }, ATTRS), { gpa_highschool: '3.9', gpa_undergrad: '3.1' })
  assert.equal(matchesCondition(gpaUnder, { gpa_undergrad: '2.0' }), true)
})

const node = (id: string, extra: Record<string, unknown> = {}) => ({ id, condition: [], ...extra })
const hangingGraph = {
  nodes: [
    node('visa', { condition: international }),
    node('group'),
    node('note-in-group', { parentId: 'group' }),
    node('nested-group', { parentId: 'group' }),
    node('deep', { parentId: 'nested-group' }),
    node('apply'),
    node('apply-group'),
    node('apply-note', { parentId: 'apply-group' }),
  ],
  edges: [
    { id: 'e1', source: 'visa', target: 'group', connectorKey: 'dotted' },
    { id: 'e2', source: 'apply', target: 'apply-group', connectorKey: 'dotted' },
    { id: 'e3', source: 'apply', target: 'visa', connectorKey: 'route' },
  ],
} as unknown as CompiledGraph

test('what hangs off a step that does not apply goes with it, including everything inside the groups', () => {
  assert.deepEqual([...stepsNotForMe(hangingGraph, { residency: 'domestic' })].sort(), ['deep', 'group', 'nested-group', 'note-in-group', 'visa'])
})

test('nothing hangs off a step that applies, and a route line does not carry the fade', () => {
  assert.deepEqual([...stepsNotForMe(hangingGraph, { residency: 'international' })], [])
  assert.equal(stepsNotForMe(hangingGraph, { residency: 'domestic' }).has('apply'), false)
})

const gpaBlock = (aCond: unknown[], bCond: unknown[]) =>
  ({
    nodes: [node('parent'), node('block'), node('act', { parentId: 'block', condition: aCond }), node('sat', { parentId: 'block', condition: bCond }), node('other')],
    edges: [{ id: 'e', source: 'parent', target: 'block', connectorKey: 'dotted' }],
  }) as unknown as CompiledGraph

test('a hanging block goes only when every step inside it is out', () => {
  const low = [{ facet: 'gpa_highschool', op: 'lt' as const, values: ['3.5'] }]
  const high = [{ facet: 'gpa_highschool', op: 'gte' as const, values: ['3.5'] }]
  // Both options need a GPA under 3.5: a 3.8 student drops the whole block, the parent step stays.
  assert.deepEqual([...stepsNotForMe(gpaBlock(low, low), { gpa_highschool: '3.8' })].sort(), ['act', 'block', 'sat'])
  // One option applies: the block stays and only the other option is faded.
  assert.deepEqual([...stepsNotForMe(gpaBlock(low, high), { gpa_highschool: '3.8' })].sort(), ['act'])
  // Nothing answered yet: nothing is out.
  assert.deepEqual([...stepsNotForMe(gpaBlock(low, low), {})], [])
})

test('leaving a step out joins the route around it and drops what hung off it', () => {
  const g = {
    nodes: [node('a'), node('x', { condition: international }), node('b'), node('block'), node('inside', { parentId: 'block' })],
    edges: [
      { id: 'r1', source: 'a', target: 'x', connectorKey: 'route' },
      { id: 'r2', source: 'x', target: 'b', connectorKey: 'route' },
      { id: 'd1', source: 'x', target: 'block', connectorKey: 'dotted' },
    ],
    stages: [{ id: 's', label: 'Apply', x: 0, y: 0, h: 10, connectorId: 'r2', at: 0.5 }],
    route: ['a', 'x', 'b'],
    needsReview: [],
    offRoute: [],
  } as unknown as CompiledGraph
  const out = stepsNotForMe(g, { residency: 'domestic' })
  const result = leaveOutSteps(g, out)
  assert.deepEqual(result.nodes.map((n) => n.id), ['a', 'b'])
  assert.deepEqual(result.edges.map((e) => [e.source, e.target, e.connectorKey]), [['a', 'b', 'route']])
  assert.deepEqual(result.route, ['a', 'b'])
  assert.equal(result.stages[0]!.connectorId, result.edges[0]!.id)
  assert.equal(leaveOutSteps(g, new Set()), g)
})

test('two left-out steps in a row still leave one joined route, whichever is handled first', () => {
  const g = {
    nodes: [node('a'), node('x'), node('y'), node('b')],
    edges: [
      { id: 'r1', source: 'a', target: 'x', connectorKey: 'route' },
      { id: 'r2', source: 'x', target: 'y', connectorKey: 'route' },
      { id: 'r3', source: 'y', target: 'b', connectorKey: 'route' },
    ],
    stages: [],
    route: ['a', 'x', 'y', 'b'],
    needsReview: [],
    offRoute: [],
  } as unknown as CompiledGraph
  for (const order of [['x', 'y'], ['y', 'x']]) {
    const result = leaveOutSteps(g, new Set(order))
    assert.deepEqual(result.edges.map((e) => [e.source, e.target]), [['a', 'b']], order.join())
  }
})

test('hiding completed steps takes a done step and its dotted tasks, but not skipped or in progress ones', () => {
  const done = new Map([['visa', 'done'], ['apply-note', 'skipped']])
  assert.deepEqual([...stepsDone(hangingGraph, done)].sort(), ['deep', 'group', 'nested-group', 'note-in-group', 'visa'])
  assert.deepEqual([...stepsDone(hangingGraph, new Map([['apply', 'in_progress']]))], [])
})

test('a task group left with only done steps goes too', () => {
  const g = gpaBlock([], [])
  assert.deepEqual([...stepsDone(g, new Map([['act', 'done'], ['sat', 'done']]))].sort(), ['act', 'block', 'sat'])
  assert.deepEqual([...stepsDone(g, new Map([['act', 'done']]))], ['act'])
})

test('leaving out the first and last route steps moves the start and end lines to the steps still shown', () => {
  const g = {
    nodes: [node('a', { startLine: { side: 'left', length: 60 } }), node('b'), node('c'), node('d', { endLine: { side: 'right', length: 60 } })],
    edges: [
      { id: 'r1', source: 'a', target: 'b', connectorKey: 'route' },
      { id: 'r2', source: 'b', target: 'c', connectorKey: 'route' },
      { id: 'r3', source: 'c', target: 'd', connectorKey: 'route' },
    ],
    stages: [],
    route: ['a', 'b', 'c', 'd'],
    needsReview: [],
    offRoute: [],
  } as unknown as CompiledGraph
  const result = leaveOutSteps(g, new Set(['a', 'd']))
  const byId = new Map(result.nodes.map((n) => [n.id, n]))
  assert.deepEqual(byId.get('b')!.startLine, { side: 'left', length: 60 })
  assert.deepEqual(byId.get('c')!.endLine, { side: 'right', length: 60 })
})

test('a task comes along the route where the step it hangs off is', () => {
  const g = { ...hangingGraph, route: ['apply', 'visa'] } as unknown as CompiledGraph
  const order = routeOrder(g)
  assert.equal(order.get('apply'), 0)
  assert.equal(order.get('apply-note'), 0)
  assert.equal(order.get('visa'), 1)
  assert.equal(order.get('deep'), 1)
})

const chain = {
  nodes: [node('a', { startLine: { side: 'left', length: 60 } }), node('x'), node('y'), node('b', { endLine: { side: 'right', length: 60 } }), node('tasks')],
  edges: [
    { id: 'r1', source: 'a', target: 'x', connectorKey: 'route' },
    { id: 'r2', source: 'x', target: 'y', connectorKey: 'route' },
    { id: 'r3', source: 'y', target: 'b', connectorKey: 'route' },
    { id: 'd1', source: 'x', target: 'tasks', connectorKey: 'dotted' },
  ],
  stages: [
    { id: 'on-r2', label: 'Middle', x: 0, y: 0, h: 10, connectorId: 'r2', at: 0.5 },
    { id: 'on-dotted', label: 'Tasks', x: 0, y: 0, h: 10, connectorId: 'd1', at: 0.5 },
    { id: 'on-start', label: 'Begin', x: 0, y: 0, h: 10, connectorId: 'lead:start:a', at: 0.5 },
    { id: 'free', label: 'Loose', x: 0, y: 0, h: 10 },
  ],
  route: ['a', 'x', 'y', 'b'],
  needsReview: [],
  offRoute: [],
} as unknown as CompiledGraph

test('a stage on a line between two left-out steps ends up on the line that joins the route around both', () => {
  const result = leaveOutSteps(chain, new Set(['x', 'y', 'tasks']))
  const stage = result.stages.find((st) => st.id === 'on-r2')!
  assert.deepEqual(result.edges.map((e) => [e.source, e.target]), [['a', 'b']])
  assert.equal(stage.connectorId, result.edges[0]!.id)
  assert.equal(stage.at, 0.5)
})

test('a stage on a line that is gone for good goes with it, and a loose stage stays', () => {
  const ids = leaveOutSteps(chain, new Set(['x', 'y', 'tasks'])).stages.map((st) => st.id)
  assert.equal(ids.includes('on-dotted'), false)
  assert.equal(ids.includes('free'), true)
})

test('a stage on the start line moves with it to the step that gets it', () => {
  const result = leaveOutSteps(chain, new Set(['a']))
  assert.equal(result.stages.find((st) => st.id === 'on-start')!.connectorId, 'lead:start:x')
  assert.ok(result.nodes.find((n) => n.id === 'x')!.startLine)
})

const staged = (stages: { id: string; connectorId: string }[]) =>
  ({
    nodes: [node('start'), node('done'), node('next')],
    edges: [
      { id: 'r1', source: 'start', target: 'done', connectorKey: 'route' },
      { id: 'r2', source: 'done', target: 'next', connectorKey: 'route' },
    ],
    stages: stages.map((st) => ({ ...st, label: st.id, x: 0, y: 0, h: 10, at: 0.5 })),
    route: ['start', 'done', 'next'],
    needsReview: [],
    offRoute: [],
  }) as unknown as CompiledGraph

test('hiding a step between two stages keeps the later stage on the joined line', () => {
  const result = leaveOutSteps(staged([{ id: 'stage-1', connectorId: 'r1' }, { id: 'stage-2', connectorId: 'r2' }]), new Set(['done']))
  assert.deepEqual(result.stages.map((st) => [st.id, st.connectorId]), [['stage-2', result.edges[0]!.id]])
})

test('with a stage only before the hidden step, that stage stays on the joined line', () => {
  const result = leaveOutSteps(staged([{ id: 'stage-1', connectorId: 'r1' }]), new Set(['done']))
  assert.deepEqual(result.stages.map((st) => [st.id, st.connectorId]), [['stage-1', result.edges[0]!.id]])
})

const ends = (stages: { id: string; connectorId: string }[]) =>
  ({
    nodes: [node('a', { startLine: { side: 'left', length: 60 } }), node('b'), node('c'), node('d', { endLine: { side: 'right', length: 60 } })],
    edges: [
      { id: 'r1', source: 'a', target: 'b', connectorKey: 'route' },
      { id: 'r2', source: 'b', target: 'c', connectorKey: 'route' },
      { id: 'r3', source: 'c', target: 'd', connectorKey: 'route' },
    ],
    stages: stages.map((st) => ({ ...st, label: st.id, x: 0, y: 0, h: 10, at: 0.5 })),
    route: ['a', 'b', 'c', 'd'],
    needsReview: [],
    offRoute: [],
  }) as unknown as CompiledGraph

test('hiding the first step moves the stage after it onto the new start line, in place of the start line stage', () => {
  const result = leaveOutSteps(ends([{ id: 'stage-0', connectorId: 'lead:start:a' }, { id: 'stage-1', connectorId: 'r1' }]), new Set(['a']))
  assert.deepEqual(result.stages.map((st) => [st.id, st.connectorId]), [['stage-1', 'lead:start:b']])
})

test('with no stage after the hidden first step, the start line stage moves with the start line', () => {
  const result = leaveOutSteps(ends([{ id: 'stage-0', connectorId: 'lead:start:a' }]), new Set(['a']))
  assert.deepEqual(result.stages.map((st) => [st.id, st.connectorId]), [['stage-0', 'lead:start:b']])
})

test('hiding the last step keeps the end line stage over the one before the hidden step', () => {
  const result = leaveOutSteps(ends([{ id: 'stage-3', connectorId: 'r3' }, { id: 'stage-end', connectorId: 'lead:end:d' }]), new Set(['d']))
  assert.deepEqual(result.stages.map((st) => [st.id, st.connectorId]), [['stage-end', 'lead:end:c']])
})

test('hiding the last step with no end line stage moves the stage before it onto the new end line', () => {
  const result = leaveOutSteps(ends([{ id: 'stage-3', connectorId: 'r3' }]), new Set(['d']))
  assert.deepEqual(result.stages.map((st) => [st.id, st.connectorId]), [['stage-3', 'lead:end:c']])
})

test('hiding the first two steps keeps only the latest of their stages on the start line', () => {
  const result = leaveOutSteps(ends([{ id: 'stage-0', connectorId: 'lead:start:a' }, { id: 'stage-1', connectorId: 'r1' }, { id: 'stage-2', connectorId: 'r2' }]), new Set(['a', 'b']))
  assert.deepEqual(result.stages.map((st) => [st.id, st.connectorId]), [['stage-2', 'lead:start:c']])
})

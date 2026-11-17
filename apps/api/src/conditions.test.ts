import assert from 'node:assert/strict'
import { test } from 'node:test'
import { audienceLabel, cleanAnswers, facetsUsed, leaveOutSteps, matchesCondition, stepsNotForMe, type CompiledGraph } from '@ecm/graph-core'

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
  assert.deepEqual(facetsUsed([[], international, undefined]), ['residency'])
  assert.deepEqual(facetsUsed([[], undefined]), [])
})

test('cleanAnswers drops unknown facets, unknown values and non-strings', () => {
  assert.deepEqual(cleanAnswers({ residency: 'international', major: 'cs', other: 1 }), { residency: 'international' })
  assert.deepEqual(cleanAnswers({ residency: 'martian' }), {})
  assert.deepEqual(cleanAnswers(null), {})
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
  assert.equal(audienceLabel(gpaUnder), 'High school GPA under 3.5')
  assert.equal(audienceLabel(gpaFrom), 'High school GPA 3.5 or higher')
})

test('cleanAnswers keeps a GPA only when it is a number in range', () => {
  assert.deepEqual(cleanAnswers({ gpa_highschool: '3.4' }), { gpa_highschool: '3.4' })
  assert.deepEqual(cleanAnswers({ gpa_highschool: ' 3.40 ' }), { gpa_highschool: '3.4' })
  assert.deepEqual(cleanAnswers({ gpa_highschool: 'abc' }), {})
  assert.deepEqual(cleanAnswers({ gpa_highschool: '' }), {})
  assert.deepEqual(cleanAnswers({ gpa_highschool: '9' }), {})
  assert.deepEqual(cleanAnswers({ gpa_highschool: '-1' }), {})
})

test('each level of study has its own GPA', () => {
  assert.deepEqual(cleanAnswers({ gpa_highschool: '3.9', gpa_undergrad: '3.1' }), { gpa_highschool: '3.9', gpa_undergrad: '3.1' })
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

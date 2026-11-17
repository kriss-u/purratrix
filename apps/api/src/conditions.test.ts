import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanAnswers, facetsUsed, matchesCondition } from '@ecm/graph-core'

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
  assert.deepEqual(cleanAnswers({ residency: 'international', gpa: '4', other: 1 }), { residency: 'international' })
  assert.deepEqual(cleanAnswers({ residency: 'martian' }), {})
  assert.deepEqual(cleanAnswers(null), {})
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileRoadmap, parseRoadmapDoc } from '@purratrix/graph-core'
import { AttributeInput, valuesFromClaims } from './attributes.ts'

const option = (key: string, idpValue: string | null) => ({ key, idpValue })
const seniority = { key: 'seniority', kind: 'choice', idpClaim: 'groups', options: [option('junior', '/eng/junior'), option('senior', '/eng/senior')] }

test('a choice attribute takes the first option whose claim value the provider sent, from a list or a single string', () => {
  assert.deepEqual(valuesFromClaims([seniority] as never, { groups: ['/staff', '/eng/senior'] }), { seniority: 'senior' })
  assert.deepEqual(valuesFromClaims([seniority] as never, { groups: '/eng/junior' }), { seniority: 'junior' })
})

test('a missing claim or one that matches no option gives no value, so the person leaves the cohort', () => {
  assert.deepEqual(valuesFromClaims([seniority] as never, {}), {})
  assert.deepEqual(valuesFromClaims([seniority] as never, { groups: ['/sales'] }), {})
  assert.deepEqual(valuesFromClaims([seniority] as never, { groups: [{ nested: true }, 42] }), {})
})

test('claims can be read by dotted path, and a number attribute reads the claim as is', () => {
  const level = { key: 'level', kind: 'number', idpClaim: 'org.level', options: [] }
  assert.deepEqual(valuesFromClaims([level] as never, { org: { level: 4 } }), { level: '4' })
  assert.deepEqual(valuesFromClaims([level] as never, { org: 'flat' }), {})
})

const base = { key: 'residency', name: 'Residency', question: 'Where do you live?', noun: 'students', kind: 'choice', source: 'self', options: [{ key: 'domestic', label: 'Domestic' }, { key: 'international', label: 'International' }] }
const issue = (input: unknown) => {
  const r = AttributeInput.safeParse(input)
  return r.success ? null : r.error.issues[0]?.message
}

test('attribute input is checked before anything is written', () => {
  assert.equal(issue(base), null)
  assert.match(issue({ ...base, key: 'Residency' })!, /lower case/)
  assert.equal(issue({ ...base, options: [base.options[0]] }), 'A choice needs at least two options')
  assert.equal(issue({ ...base, options: [base.options[0], base.options[0]] }), 'Two options have the same key')
  assert.equal(issue({ ...base, kind: 'number' }), 'A number has no options')
  assert.equal(issue({ ...base, kind: 'number', options: [], min: 5, max: 1 }), 'The lowest value is above the highest')
  assert.equal(issue({ ...base, source: 'idp' }), 'Name the sign-in claim the value comes from')
  assert.equal(issue({ ...base, source: 'idp', idpClaim: 'groups' }), 'Give each option the claim value that selects it')
})

test('the published text says who a step is for in the attribute\'s own words, and falls back to the key for one that is gone', () => {
  const step = { source: 'inline', id: 'r', typeKey: 'key_step', x: 0, y: 0, w: 160, h: 32, content: { title: 'Visa', details: '', links: [], condition: [{ facet: 'seniority', op: 'is', values: ['senior'] }], rule: null } }
  const doc = parseRoadmapDoc({ schemaVersion: 1, rootNodeId: 'r', stages: [], nodes: [step], edges: [] })
  const attributes = { seniority: { name: 'Seniority', question: 'How senior are you?', noun: 'engineers', values: { junior: 'Junior', senior: 'Senior' } } }
  assert.equal(compileRoadmap(doc, { attributes }).graph.nodes[0]?.audience, 'Senior engineers only')
  assert.equal(compileRoadmap(doc).graph.nodes[0]?.audience, 'senior seniority only')
})

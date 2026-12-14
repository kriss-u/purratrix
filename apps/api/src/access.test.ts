import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AttributeSource, Attributes } from '@purratrix/graph-core'
import { canOpen, checkAccessCondition, type Reader } from './access.ts'

const attributes: Attributes = {
  team: { source: 'idp', name: 'Team', question: 'Which team?', noun: 'staff', values: { eng: 'Engineering', sales: 'Sales' } },
  level: { source: 'admin', kind: 'number', name: 'Level', question: 'Level?', noun: 'staff', values: {} },
  residency: { source: 'self', name: 'Residency', question: 'Where do you live?', noun: 'students', values: { domestic: 'Domestic', international: 'International' } },
}
const member = (answers: Record<string, string>, sources: Record<string, AttributeSource>): Reader => ({ staff: false, answers, sources })
const cohorts = (accessCondition: unknown) => ({ access: 'cohorts', accessCondition })
const engOnly = cohorts([{ facet: 'team', op: 'is', values: ['eng'] }])

test('everyone opens a public roadmap; a signed-in one needs a session', () => {
  assert.equal(canOpen({ access: 'public', accessCondition: [] }, null, attributes), true)
  assert.equal(canOpen({ access: 'signedIn', accessCondition: [] }, null, attributes), false)
  assert.equal(canOpen({ access: 'signedIn', accessCondition: [] }, member({}, {}), attributes), true)
})

test('a cohort roadmap opens only for people whose trusted values match every clause', () => {
  assert.equal(canOpen(engOnly, null, attributes), false)
  assert.equal(canOpen(engOnly, member({ team: 'eng' }, { team: 'idp' }), attributes), true)
  assert.equal(canOpen(engOnly, member({ team: 'sales' }, { team: 'idp' }), attributes), false)
  const both = cohorts([{ facet: 'team', op: 'is', values: ['eng'] }, { facet: 'level', op: 'gte', values: ['3'] }])
  assert.equal(canOpen(both, member({ team: 'eng', level: '4' }, { team: 'idp', level: 'admin' }), attributes), true)
  assert.equal(canOpen(both, member({ team: 'eng', level: '2' }, { team: 'idp', level: 'admin' }), attributes), false)
})

test('access fails closed: no value, a self-given value, an unknown attribute or a damaged condition all mean no', () => {
  assert.equal(canOpen(engOnly, member({}, {}), attributes), false)
  // "Everyone except sales" still needs a value: someone with none is not let in.
  assert.equal(canOpen(cohorts([{ facet: 'team', op: 'isNot', values: ['sales'] }]), member({}, {}), attributes), false)
  assert.equal(canOpen(engOnly, member({ team: 'eng' }, { team: 'self' }), attributes), false)
  assert.equal(canOpen(cohorts([{ facet: 'residency', op: 'is', values: ['domestic'] }]), member({ residency: 'domestic' }, { residency: 'self' }), attributes), false)
  assert.equal(canOpen(cohorts([{ facet: 'gone', op: 'is', values: ['x'] }]), member({ gone: 'x' }, { gone: 'admin' }), attributes), false)
  assert.equal(canOpen(cohorts([]), member({ team: 'eng' }, { team: 'idp' }), attributes), false)
  assert.equal(canOpen(cohorts('not a list'), member({ team: 'eng' }, { team: 'idp' }), attributes), false)
  assert.equal(canOpen({ access: 'something new', accessCondition: [] }, member({}, {}), attributes), false)
})

test('editors and admins open every roadmap', () => {
  assert.equal(canOpen(engOnly, { staff: true, answers: {}, sources: {} }, attributes), true)
})

test('only admin- or sign-in-set attributes, with values they have, can restrict a roadmap', () => {
  assert.deepEqual(checkAccessCondition([{ facet: 'team', op: 'is', values: ['eng'] }], attributes), [{ facet: 'team', op: 'is', values: ['eng'] }])
  assert.throws(() => checkAccessCondition([], attributes), /at least one/)
  assert.throws(() => checkAccessCondition([{ facet: 'residency', op: 'is', values: ['domestic'] }], attributes), /themselves/)
  assert.throws(() => checkAccessCondition([{ facet: 'team', op: 'is', values: ['marketing'] }], attributes), /from its list/)
  assert.throws(() => checkAccessCondition([{ facet: 'team', op: 'lt', values: ['eng'] }], attributes), /from its list/)
  assert.throws(() => checkAccessCondition([{ facet: 'level', op: 'is', values: ['3'] }], attributes), /one limit/)
  assert.throws(() => checkAccessCondition([{ facet: 'nope', op: 'is', values: ['x'] }], attributes), /from the list/)
  assert.throws(
    () => checkAccessCondition([{ facet: 'team', op: 'is', values: ['eng'] }, { facet: 'team', op: 'isNot', values: ['sales'] }], attributes),
    /once/,
  )
})

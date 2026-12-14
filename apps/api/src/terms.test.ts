import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultTermDates, ruleDate, termLabel, type ScheduleRules } from '@purratrix/graph-core'

const rules: ScheduleRules = {
  priority: { fall: { month: 12, day: 1, yearOffset: -1 }, q1: { month: 1, day: 15, yearOffset: 0 } },
  deposit: { fall: { month: 5, day: 1, yearOffset: 0 } },
}

test("a schedule gives each kind of deadline its date in the term's period, counting the year offset from the term's year", () => {
  assert.deepEqual(defaultTermDates({ period: 'fall', year: 2027 }, rules), { priority: '2026-12-01', deposit: '2027-05-01' })
  assert.deepEqual(defaultTermDates({ period: 'q1', year: 2027 }, rules), { priority: '2027-01-15' })
  assert.deepEqual(defaultTermDates({ period: 'summer', year: 2027 }, rules), {})
  assert.deepEqual(defaultTermDates({ period: 'fall', year: 2027 }, {}), {})
})

test('a day past the end of the month lands on its last day', () => {
  assert.equal(ruleDate({ month: 2, day: 30, yearOffset: 0 }, { period: 'x', year: 2028 }), '2028-02-29')
})

test('a term is named with the period name an admin gave it, or its key when the name is unknown', () => {
  assert.equal(termLabel({ period: 'q1', year: 2027 }, { q1: { name: 'Quarter 1' } }), 'Quarter 1 2027')
  assert.equal(termLabel({ period: 'q1', year: 2027 }), 'q1 2027')
})

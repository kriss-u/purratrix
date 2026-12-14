import assert from 'node:assert/strict'
import test from 'node:test'
import { nextDeadline, RecheckInput, recheckDue, recheckInstruction, textChanged } from './assistant/recheck.ts'

const at = (iso: string) => new Date(iso)

test('"every N days" is due when the last check is N days old, a little early allowed, and right away when never checked', () => {
  const weekly = { mode: 'every' as const, days: 7 }
  assert.equal(recheckDue(weekly, null, at('2027-01-01T06:00:00Z'), null), true)
  assert.equal(recheckDue(weekly, at('2027-01-01T06:00:00Z'), at('2027-01-07T06:00:00Z'), null), false)
  // The daily job ran a little earlier than a week later: still due.
  assert.equal(recheckDue(weekly, at('2027-01-01T06:05:00Z'), at('2027-01-08T06:00:00Z'), null), true)
  assert.equal(recheckDue(weekly, at('2027-01-01T06:00:00Z'), at('2027-01-08T03:00:00Z'), null), false)
})

test('"N days before a deadline" is due once in the N days before each deadline, and never without one', () => {
  const s = { mode: 'before_deadline' as const, days: 14 }
  const deadline = '2027-03-01'
  assert.equal(recheckDue(s, null, at('2027-02-10T06:00:00Z'), deadline), false, 'too early')
  assert.equal(recheckDue(s, null, at('2027-02-15T06:00:00Z'), deadline), true, 'window open')
  assert.equal(recheckDue(s, at('2027-02-15T06:00:00Z'), at('2027-02-16T06:00:00Z'), deadline), false, 'already checked in this window')
  assert.equal(recheckDue(s, at('2027-01-20T06:00:00Z'), at('2027-02-20T06:00:00Z'), deadline), true, 'checked before the window only')
  assert.equal(recheckDue(s, null, at('2027-03-02T06:00:00Z'), deadline), false, 'deadline passed')
  assert.equal(recheckDue(s, null, at('2027-02-20T06:00:00Z'), null), false, 'no deadline to come')
  assert.equal(recheckDue({ mode: null, days: null }, null, at('2027-02-20T06:00:00Z'), deadline), false, 'off')
})

test('the next deadline is the earliest not yet past, so each deadline of a term gets its own check', () => {
  const dates = ['2027-05-01', '2027-02-01', '2027-03-15']
  assert.equal(nextDeadline(dates, at('2027-01-10T06:00:00Z')), '2027-02-01')
  assert.equal(nextDeadline(dates, at('2027-02-01T06:00:00Z')), '2027-02-01')
  assert.equal(nextDeadline(dates, at('2027-02-02T06:00:00Z')), '2027-03-15')
  assert.equal(nextDeadline(dates, at('2027-06-01T06:00:00Z')), null)
  // A check before February's deadline does not count for March's: its window (30 days before March 15) opens on February 13.
  const s = { mode: 'before_deadline' as const, days: 30 }
  const checked = at('2027-01-15T06:00:00Z')
  const due = (now: string) => recheckDue(s, checked, at(now), nextDeadline(dates, at(now)))
  assert.equal(due('2027-02-02T06:00:00Z'), false)
  assert.equal(due('2027-02-20T06:00:00Z'), true)
})

test('only a change in the text counts, page by page', () => {
  assert.equal(textChanged(['Apply by March 1.'], ['Apply by March 1.']), false)
  assert.equal(textChanged(['Apply by March 1.'], ['Apply by March 15.']), true)
  assert.equal(textChanged(['a', 'b'], ['a']), true)
})

test('the run is told which pages changed, and to change only what they affect', () => {
  const text = recheckInstruction(['uni.edu: deadlines', 'uni.edu: fees'])
  assert.match(text, /"uni.edu: deadlines", "uni.edu: fees"/)
  assert.match(text, /Change nothing their changes do not affect/)
  assert.ok(recheckInstruction(Array.from({ length: 200 }, (_, i) => `page ${i}`)).length <= 2000)
})

test('the setting takes both a mode and 1 to 365 days, or neither', () => {
  assert.ok(RecheckInput.safeParse({ mode: 'every', days: 7 }).success)
  assert.ok(RecheckInput.safeParse({ mode: null, days: null }).success)
  assert.ok(!RecheckInput.safeParse({ mode: 'every', days: null }).success)
  assert.ok(!RecheckInput.safeParse({ mode: 'hourly', days: 1 }).success)
  assert.ok(!RecheckInput.safeParse({ mode: 'every', days: 0 }).success)
  assert.ok(!RecheckInput.safeParse({ mode: 'every', days: 400 }).success)
})

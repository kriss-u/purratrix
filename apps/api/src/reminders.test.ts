import assert from 'node:assert/strict'
import test from 'node:test'
import type { CompiledGraph } from '@purratrix/graph-core'
import { dueReminders, sentKey, type DueInput } from './reminders/due.ts'
import { digestMail, longDate, whenText } from './reminders/email.ts'

const node = (id: string, title: string, extra: Record<string, unknown> = {}) => ({ id, typeKey: 'key_step', x: 0, y: 0, w: 100, h: 40, title, details: '', links: [], condition: [], ...extra })
/** A small roadmap: a dated step, a step for international readers only, a step due a month after starting, and a step with a task hanging off it. */
const graph = {
  stages: [],
  nodes: [
    node('visa', 'Apply for a visa', { deadline: { date: '2027-03-15', type: 'custom', label: 'Mar 15', fromTerm: false }, condition: [{ facet: 'residency', op: 'is', values: ['international'] }] }),
    node('fees', 'Pay the fees', { deadline: { date: '2027-03-10', type: 'fees', label: 'Mar 10', fromTerm: true } }),
    node('plan', 'Hand in a study plan', { due: { amount: 1, unit: 'months', after: 'start' } }),
    node('form', 'Housing form', { deadline: { date: '2027-03-02', type: 'custom', label: 'Mar 2', fromTerm: false } }),
    node('old', 'Already past', { deadline: { date: '2027-02-01', type: 'custom', label: 'Feb 1', fromTerm: false } }),
  ],
  edges: [],
  route: ['visa', 'fees', 'plan', 'form', 'old'],
  needsReview: [],
  offRoute: [],
} as unknown as CompiledGraph

const input = (over: Partial<DueInput> = {}): DueInput => ({
  graph,
  dates: {},
  answers: { residency: 'international' },
  marks: new Map(),
  today: '2027-03-01',
  leadDays: [14, 3, 1],
  sent: new Set(),
  ...over,
})
const ids = (items: { nodeId: string }[]) => items.map((i) => i.nodeId)

test('deadlines within a reminder day are due, soonest first, at the nearest reminder day', () => {
  const items = dueReminders(input())
  assert.deepEqual(ids(items), ['form', 'fees', 'visa'])
  assert.deepEqual(items.map((i) => [i.daysLeft, i.leadDays]), [[1, 1], [9, 14], [14, 14]])
})

test('a deadline further off than every reminder day, or already past, is left out', () => {
  assert.deepEqual(ids(dueReminders(input({ leadDays: [1] }))), ['form'])
  assert.deepEqual(ids(dueReminders(input({ today: '2027-03-03', leadDays: [1] }))), [])
})

test('a deadline today is due at reminder day 0, and only when 0 is chosen', () => {
  assert.deepEqual(dueReminders(input({ today: '2027-03-02', leadDays: [0] })).map((i) => [i.nodeId, i.daysLeft]), [['form', 0]])
  assert.deepEqual(ids(dueReminders(input({ today: '2027-03-02', leadDays: [3, 1] }))).includes('form'), true)
  assert.deepEqual(ids(dueReminders(input({ today: '2027-03-02', leadDays: [3, 1], sent: new Set([sentKey('form', '2027-03-02', 1)]) }))).includes('form'), false)
})

test('a reminder already sent is not sent again, but the next reminder day is', () => {
  const sent = new Set([sentKey('fees', '2027-03-10', 14)])
  assert.equal(ids(dueReminders(input({ sent }))).includes('fees'), false)
  // Two days later fees is 7 days off: still within 14, already sent; not yet within 3.
  assert.equal(ids(dueReminders(input({ sent, today: '2027-03-03' }))).includes('fees'), false)
  const at3 = dueReminders(input({ sent, today: '2027-03-07' })).find((i) => i.nodeId === 'fees')
  assert.deepEqual([at3?.daysLeft, at3?.leadDays], [3, 3])
})

test('after days without a run, a deadline gets one line, at the nearest reminder day', () => {
  // Never reminded and now 2 days off: one line, for the 3-day reminder, not one for each reminder day it passed.
  const items = dueReminders(input({ today: '2027-03-08' })).filter((i) => i.nodeId === 'fees')
  assert.deepEqual(items.map((i) => i.leadDays), [3])
})

test('a deadline that moved to another date is reminded again', () => {
  const sent = new Set([sentKey('fees', '2027-03-09', 14)])
  assert.equal(ids(dueReminders(input({ sent }))).includes('fees'), true)
})

test('steps that are not for the person, done or skipped are left out', () => {
  assert.equal(ids(dueReminders(input({ answers: { residency: 'domestic' } }))).includes('visa'), false)
  // An unanswered question never rules a step out, as on the page.
  assert.equal(ids(dueReminders(input({ answers: {} }))).includes('visa'), true)
  assert.equal(ids(dueReminders(input({ marks: new Map([['fees', 'done']]) }))).includes('fees'), false)
  assert.equal(ids(dueReminders(input({ marks: new Map([['fees', 'skipped']]) }))).includes('fees'), false)
  assert.equal(ids(dueReminders(input({ marks: new Map([['fees', 'in_progress']]) }))).includes('fees'), true)
})

test('a deadline counted from the start is due once the person says when they started', () => {
  assert.equal(ids(dueReminders(input())).includes('plan'), false)
  const items = dueReminders(input({ dates: { startedOn: '2027-02-05' } }))
  assert.deepEqual(items.find((i) => i.nodeId === 'plan')?.date, '2027-03-05')
})

test('no reminder days means no reminders', () => {
  assert.deepEqual(dueReminders(input({ leadDays: [] })), [])
})

test('the email escapes editors’ text and carries one-click unsubscribe', () => {
  const mail = digestMail({
    to: 'reader@example.test',
    name: 'Ann',
    roadmaps: [
      { title: 'Kittens <b>& co</b>', url: 'https://x.test/roadmaps/k', unsubscribeUrl: 'https://x.test/reminders/unsubscribe?t=a', items: [{ nodeId: 'n', title: '<img src=x onerror=alert(1)>\r\nBcc: evil@x.test', date: '2027-03-02', daysLeft: 1, leadDays: 1 }] },
    ],
    unsubscribeAllUrl: 'https://x.test/reminders/unsubscribe?t=all',
    oneClickUrl: 'https://x.test/reminders/one-click?t=all',
    settingsUrl: 'https://x.test/profile',
  })
  assert.equal(mail.html.includes('<img'), false)
  assert.equal(mail.html.includes('&lt;img src=x onerror=alert(1)&gt;'), true)
  assert.equal(mail.html.includes('Kittens &lt;b&gt;&amp; co&lt;/b&gt;'), true)
  assert.equal(/[\r\n]/.test(mail.subject), false)
  assert.equal(mail.subject, 'Due tomorrow: <img src=x onerror=alert(1)> Bcc: evil@x.test')
  assert.equal(mail.text.includes('\nBcc:'), false)
  assert.equal(mail.headers['List-Unsubscribe'], '<https://x.test/reminders/one-click?t=all>')
  assert.equal(mail.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click')
  assert.equal(mail.text.includes(': Tuesday, 2 March 2027 (tomorrow)'), true)
})

test('dates and nearness read naturally', () => {
  assert.equal(longDate('2027-03-02'), 'Tuesday, 2 March 2027')
  assert.deepEqual([whenText(0), whenText(1), whenText(5)], ['today', 'tomorrow', 'in 5 days'])
})

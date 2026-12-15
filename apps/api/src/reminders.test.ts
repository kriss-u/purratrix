import assert from 'node:assert/strict'
import test from 'node:test'
import type { CompiledGraph } from '@purratrix/graph-core'
import { dueReminders, personDeadlines, sentKey, type DueInput } from './reminders/due.ts'
import { calendarFile, escapeText, fold } from './reminders/ics.ts'
import { scrubUrl } from './logging.ts'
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

test('a person’s deadlines are every dated step that is theirs to meet, whenever it falls', () => {
  const all = personDeadlines(input({ dates: { startedOn: '2027-02-05' }, marks: new Map([['fees', 'done']]) }))
  assert.deepEqual(all.map((d) => d.nodeId).sort(), ['form', 'old', 'plan', 'visa'])
  assert.equal(personDeadlines(input({ answers: { residency: 'domestic' } })).some((d) => d.nodeId === 'visa'), false)
})

test('calendar text is escaped so a title can’t end a line or add a property', () => {
  assert.equal(escapeText('a, b; c\\d'), 'a\\, b\\; c\\\\d')
  assert.equal(escapeText('one\r\nDTSTART:19700101\nthree'), 'one\\nDTSTART:19700101\\nthree')
  // Other control characters go; a tab is allowed in calendar text and stays.
  assert.equal(escapeText('bell\u0007tab\tok'), 'belltab\tok')
})

test('long lines fold at 75 octets without splitting a character', () => {
  const line = `SUMMARY:${'é'.repeat(60)}`
  const folded = fold(line).split('\r\n')
  assert.ok(folded.length > 1)
  for (const l of folded) assert.ok(Buffer.byteLength(l) <= 75)
  assert.ok(folded.slice(1).every((l) => l.startsWith(' ')))
  assert.equal(folded.map((l, i) => (i ? l.slice(1) : l)).join(''), line)
})

test('the calendar file has all-day events with stable ids and CRLF line ends', () => {
  const ics = calendarFile({ name: 'Deadlines', now: new Date('2027-03-01T10:00:00Z') }, [
    { uid: 'r1-n1@x.test', date: '2027-03-31', summary: 'Pay, now; please', description: 'd', url: 'https://x.test/roadmaps/k' },
  ])
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
  assert.equal(ics.split('\r\n').some((l) => l.includes('\n')), false)
  for (const want of ['BEGIN:VCALENDAR', 'VERSION:2.0', 'UID:r1-n1@x.test', 'DTSTAMP:20270301T100000Z', 'DTSTART;VALUE=DATE:20270331', 'DTEND;VALUE=DATE:20270401', 'SUMMARY:Pay\\, now\\; please']) {
    assert.ok(ics.split('\r\n').includes(want), want)
  }
})

test('secrets are taken out of logged addresses', () => {
  assert.equal(scrubUrl('/calendar/abc123.ics'), '/calendar/[redacted]')
  assert.equal(scrubUrl('/reminders/one-click?t=secret&x=1'), '/reminders/one-click?t=[redacted]&x=1')
  assert.equal(scrubUrl('/graphql'), '/graphql')
  assert.equal(scrubUrl('/roadmaps/kitten?tab=1'), '/roadmaps/kitten?tab=1')
})

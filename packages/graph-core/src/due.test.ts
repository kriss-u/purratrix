import assert from 'node:assert/strict'
import test from 'node:test'
import { compileRoadmap } from './compile.ts'
import { addToDate, dueLabel, personalDeadlines, withPersonalDeadlines } from './due.ts'
import { outlineToDoc } from './outline.ts'
import type { Registry } from './render/types.ts'
import { parseRoadmapDoc } from './schema.ts'

const box = (key: string) => ({ key, name: key, shape: 'rounded_box', fill: '#FFFFFF', border: '#000000', borderWidth: 2, radius: 8, text: '#000000', weight: 600, icon: null, group: 'main_route', order: 0 })
const specs = { key_step: box('key_step'), milestone: box('milestone') } as unknown as Registry['nodes']

/** A PhD-like roadmap: the qualifier within two years of starting, the proposal six months after the qualifier. */
const phd = () =>
  outlineToDoc(
    {
      id: 'p',
      steps: [
        { title: 'Enrol' },
        { title: 'Pass the qualifier', due: { amount: 2, unit: 'years', after: 'start' } },
        { title: 'Defend the proposal', due: { amount: 6, unit: 'months', after: 'step', step: 2 } },
        { title: 'Counts from itself', due: { amount: 1, unit: 'weeks', after: 'step', step: 4 } },
      ],
      goal: { title: 'Graduate' },
    },
    specs,
    {},
  )

test('adding time keeps the day of the month, or the last day of a shorter month', () => {
  assert.equal(addToDate('2027-01-31', 1, 'months'), '2027-02-28')
  assert.equal(addToDate('2028-02-29', 1, 'years'), '2029-02-28')
  assert.equal(addToDate('2027-08-20', 2, 'years'), '2029-08-20')
  assert.equal(addToDate('2027-11-15', 3, 'months'), '2028-02-15')
  assert.equal(addToDate('2027-12-30', 2, 'weeks'), '2028-01-13')
  assert.equal(addToDate('2027-12-31', 1, 'days'), '2028-01-01')
})

test('outlines name the step a deadline counts from by number, and drop one that counts from itself', () => {
  const doc = phd()
  const due = (id: string) => doc.nodes.find((n) => n.id === id)!.content.due
  assert.deepEqual(due('p-s2'), { amount: 2, unit: 'years', after: 'start' })
  assert.deepEqual(due('p-s3'), { amount: 6, unit: 'months', after: 'step', step: 'p-s2' })
  assert.equal(due('p-s4'), undefined)
})

test('compiling keeps the rule with words, and reports a step that counts from a step that is gone', () => {
  const { graph, issues } = compileRoadmap(phd())
  const n = (id: string) => graph.nodes.find((x) => x.id === id)!
  assert.equal(n('p-s2').due?.label, 'within 2 yrs of start')
  assert.equal(n('p-s2').due?.sentence, 'Within 2 years of starting')
  assert.equal(n('p-s3').due?.label, '6 mo after Pass the qualifier')
  assert.equal(n('p-s2').deadline, undefined, 'no date until the reader gives one')
  assert.deepEqual(issues.filter((i) => i.kind.startsWith('due')), [])

  const doc = phd()
  doc.nodes = doc.nodes.filter((x) => x.id !== 'p-s2')
  const after = compileRoadmap(parseRoadmapDoc(doc))
  assert.deepEqual(after.issues.filter((i) => i.kind === 'due_anchor_missing').map((i) => i.nodeId), ['p-s3'])
})

test('long step titles are cut so the label fits a step', () => {
  assert.equal(dueLabel({ amount: 1, unit: 'years', after: 'step', step: 'x' }, 'Pass the comprehensive written examination'), '1 yr after Pass the comprehe…')
})

test('a reader gets dates once they say when they started and finish steps', () => {
  const { graph } = compileRoadmap(phd())
  assert.equal(personalDeadlines(graph, {}).size, 0)
  const started = personalDeadlines(graph, { startedOn: '2027-08-20' })
  assert.deepEqual([...started.keys()], ['p-s2'])
  assert.equal(started.get('p-s2')!.date, '2029-08-20')
  assert.equal(started.get('p-s2')!.label, 'Aug 20, 2029')

  const both = withPersonalDeadlines(graph, { startedOn: '2027-08-20', doneOn: new Map([['p-s2', '2029-05-04']]) })
  assert.equal(both.nodes.find((x) => x.id === 'p-s3')!.deadline!.date, '2029-11-04')
  assert.ok(both.nodes.find((x) => x.id === 'p-s3')!.due, 'the rule stays, for the drawer')
  assert.equal(withPersonalDeadlines(graph, { startedOn: 'not a date' }), graph, 'nothing to work out leaves the graph as it was')
})

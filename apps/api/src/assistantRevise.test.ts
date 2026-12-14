import { outlineToDoc, type Registry, type RoadmapDocT } from '@purratrix/graph-core'
import assert from 'node:assert/strict'
import test from 'node:test'
import { completedSteps, type Catalog } from './assistant/draft.ts'
import { memoryLog } from './assistant/events.ts'
import { FakeProvider, type ChatRequest, type ToolCall } from './assistant/llm.ts'
import { docChanges, proposeRevision, toolSpecs } from './assistant/revise.ts'

const box = (key: string, group: string) => ({ key, name: key, shape: 'rounded_box', fill: '#FFFFFF', border: '#000000', borderWidth: 2, radius: 8, text: '#000000', weight: 600, icon: null, group, order: 0 })
const specs = { key_step: box('key_step', 'main_route'), mandatory: box('mandatory', 'tasks'), optional: box('optional', 'tasks'), milestone: box('milestone', 'notes'), group_box: { ...box('group_box', 'grouping'), shape: 'group' } }
const registry = {
  nodes: specs,
  connectors: { route: { key: 'route', name: 'Route', color: '#2563EB', width: 4, dash: null }, dotted: { key: 'dotted', name: 'Dotted', color: '#000', width: 2, dash: '2 6' } },
  attributes: {},
} as unknown as Registry
const catalog: Catalog = {
  roadmap: { title: 'PhD', category: 'Graduate / PhD' },
  taskTypes: [{ key: 'mandatory', name: 'Required' }, { key: 'optional', name: 'Optional' }],
  attributes: [{ key: 'entry', name: 'Entry', question: 'What degree did you enter with?', kind: 'choice', options: [{ key: 'bs', label: "Bachelor's" }, { key: 'ms', label: "Master's" }] }],
  deadlineKinds: [],
  periods: [],
}
const sources = [{ number: 1, name: 'handbook.pdf', pages: ['Students entering with a BS take the qualifier by the end of year two.', 'Defend the proposal.'] }]
const base = (): RoadmapDocT =>
  outlineToDoc({ id: 'p', steps: [{ title: 'Take courses', tasks: [{ title: 'Pick electives', type: 'optional' }] }, { title: 'Pass the qualifier' }, { title: 'Defend the proposal' }], goal: { title: 'Graduate' } }, specs as never, {})

const calls = (...list: [string, unknown][]): ToolCall[] => list.map(([name, args], i) => ({ id: `c${i}`, name, arguments: JSON.stringify(args) }))
const run = (provider: FakeProvider, extra: { stopAfter?: () => boolean; maxSteps?: number } = {}) => {
  const log = memoryLog(extra.stopAfter)
  const result = proposeRevision({
    provider,
    catalog,
    sources,
    instruction: 'Add the qualifier deadline rule for BS students and a step to publish a paper.',
    doc: base(),
    registry,
    specs: specs as never,
    attributes: {},
    idPrefix: 'r1',
    log,
    limits: { maxContextTokens: 100_000, maxOutputTokens: 2000, maxRunTokens: 400_000, maxSteps: extra.maxSteps ?? 10 },
  })
  return { log, result }
}

test('the model edits the working copy through tools, and refusals go back to it as errors', async () => {
  const provider = new FakeProvider([
    (r: ChatRequest) => {
      assert.match(r.messages[1]!.content!, /\[p-s2\] "Pass the qualifier"/, 'the outline with ids is in the request')
      assert.match(r.messages[1]!.content!, /<source number="1" name="handbook.pdf">/)
      assert.ok(r.tools!.some((t) => t.name === 'add_step') && !r.tools!.some((t) => /publish|delete|access/.test(t.name)), 'no tool publishes or deletes roadmaps')
      return {
        content: 'Looking at the qualifier.',
        toolCalls: calls(
          ['update_item', { id: 'p-s2', when: [{ facet: 'entry', op: 'is', values: ['bs'] }], sources: [{ source: 1, page: 1, quote: 'Students entering with a BS' }] }],
          ['update_item', { id: 'p-s2', deadline: 'qualifier_due' }],
          ['add_step', { after: 'p-s3', title: 'Publish a paper', sources: [{ source: 9 }] }],
        ),
      }
    },
    (r: ChatRequest) => {
      const answers = r.messages.filter((m) => m.role === 'tool').map((m) => JSON.parse(m.content))
      assert.deepEqual(answers[0], { ok: true })
      assert.match(answers[1].error, /does not exist/)
      assert.match(answers[2].error, /no source 9/)
      return {
        toolCalls: calls(
          ['propose_deadline_kind', { key: 'qualifier_due', name: 'Qualifier due', why: 'The handbook sets one.' }],
          ['update_item', { id: 'p-s2', deadline: 'qualifier_due' }],
          ['add_step', { after: 'p-s3', title: 'Publish a paper', sources: [{ source: 1, page: 2 }] }],
          ['remove_task', { id: 'p-g1-t1' }],
        ),
      }
    },
    { toolCalls: calls(['finish', { summary: 'Limited the qualifier to BS entrants, gave it a deadline, added publishing.' }]) },
  ])
  const { log, result } = run(provider)
  const r = await result
  const s2 = r.doc.nodes.find((n) => n.id === 'p-s2')!
  assert.deepEqual(s2.content.condition, [{ facet: 'entry', op: 'is', values: ['bs'] }])
  assert.deepEqual(s2.content.deadline, { type: 'qualifier_due' })
  assert.equal(r.proposals.deadlineKinds[0]!.key, 'qualifier_due')
  const added = r.doc.nodes.find((n) => n.content.title === 'Publish a paper')!
  assert.match(added.id, /^r1-/)
  const changes = docChanges(base(), r.doc)
  assert.deepEqual(changes.changed, ['p-s2'])
  assert.deepEqual(changes.added, [added.id])
  assert.deepEqual(changes.removed.map((x) => x.title), ['Pick electives'])
  assert.deepEqual(r.citations.map((c) => c.nodeId).sort(), [added.id, 'p-s2'].sort())
  assert.equal(r.summary, 'Limited the qualifier to BS entrants, gave it a deadline, added publishing.')
  assert.equal(r.stopped, null)
  const tools = log.events.filter((e) => e.type === 'tool')
  assert.ok(tools.some((e) => e.ok === false && /Could not do/.test(e.text!)), 'refused edits are shown')
  assert.ok(tools.some((e) => e.text === 'Added step “Publish a paper” after “Defend the proposal”'))
  assert.equal(log.events.filter((e) => e.type === 'text').map((e) => e.text).join(''), 'Looking at the qualifier.')
  assert.equal(log.previews.length, 4, 'a preview after each edit that changed the working copy')
})

test('Stop and the step limit end the run and keep what was done', async () => {
  let n = 0
  const editing = () => ({ toolCalls: calls(['add_task', { step: 'p-s2', title: `Task ${++n}`, type: 'mandatory' }]) })
  const stopped = await run(new FakeProvider([editing, editing, editing]), { stopAfter: () => n >= 2 }).result
  assert.equal(stopped.stopped, 'stop')
  assert.equal(stopped.doc.nodes.filter((x) => /^Task/.test(x.content.title)).length, 2)
  n = 0
  const limited = await run(new FakeProvider([editing, editing, editing]), { maxSteps: 2 }).result
  assert.equal(limited.stopped, 'steps')
})

test('a model that fails after some edits leaves them as the proposal; one that fails before any fails the run', async () => {
  const edit = { toolCalls: calls(['add_task', { step: 'p-s2', title: 'Book the exam room', type: 'mandatory' }]) }
  const partial = await run(new FakeProvider([edit])).result
  assert.equal(partial.stopped, 'error')
  assert.equal(partial.error, 'AI_UNAVAILABLE')
  assert.ok(partial.doc.nodes.some((n) => n.content.title === 'Book the exam room'))
  await assert.rejects(run(new FakeProvider([])).result, (e: unknown) => (e as { code?: string }).code === 'AI_UNAVAILABLE')
})

test('tool parameters are plain JSON Schema any OpenAI-compatible server accepts', () => {
  const text = JSON.stringify(toolSpecs())
  for (const word of ['$schema', 'additionalProperties', 'pattern', 'anyOf', '$ref', 'default']) assert.ok(!text.includes(`"${word}"`), `no ${word}`)
  const add = toolSpecs().find((t) => t.name === 'add_step')!.parameters as { properties: Record<string, unknown>; required: string[] }
  assert.deepEqual(add.required.sort(), ['after', 'title'])
})

test('the steps of an answer still arriving are read as each one is finished', () => {
  const full = JSON.stringify({ steps: [{ title: 'A "quoted" {step}', tasks: [{ title: 't', type: 'x' }] }, { title: 'B' }], goal: { title: 'G' } })
  assert.deepEqual(completedSteps(full.slice(0, full.indexOf('{"title":"B"'))).map((s) => (s as { title: string }).title), ['A "quoted" {step}'])
  assert.equal(completedSteps(full).length, 2)
  assert.equal(completedSteps('{"summary": "no steps yet"').length, 0)
})

test('the model sets deadlines that depend on the person, counted from the start or from another step', async () => {
  const provider = new FakeProvider([
    {
      toolCalls: calls(
        ['update_item', { id: 'p-s2', due: { amount: 2, unit: 'years', after: 'start' } }],
        ['update_item', { id: 'p-s3', due: { amount: 6, unit: 'months', after: 'p-s2' } }],
        ['update_item', { id: 'p-s3', due: { amount: 1, unit: 'weeks', after: 'p-s3' } }],
        ['update_item', { id: 'p-s2', due: { amount: 1, unit: 'weeks', after: 'nowhere' } }],
      ),
    },
    { toolCalls: calls(['update_item', { id: 'p-s2', remove_due: true }], ['finish', { summary: 'Set the deadlines.' }]) },
  ])
  const done = await run(provider).result
  const due = (id: string) => done.doc.nodes.find((n) => n.id === id)!.content.due
  assert.equal(due('p-s2'), undefined, 'remove_due takes it off')
  assert.deepEqual(due('p-s3'), { amount: 6, unit: 'months', after: 'step', step: 'p-s2' })
  const answers = provider.requests[1]!.messages.filter((m) => m.role === 'tool').map((m) => String(m.content))
  assert.match(answers[2]!, /cannot count its deadline from itself/)
  assert.match(answers[3]!, /nowhere\\" is not a step/)
})

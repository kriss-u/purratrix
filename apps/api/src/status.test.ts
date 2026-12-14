import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isStepStatus, isTrackable, progressCounts, renderNode, statusIconSvg, type CompiledGraph, type CompiledNode, type NodeSpec, type Registry, type StepStatus } from '@purratrix/graph-core'

const spec = (key: string, shape = 'rounded_box'): NodeSpec => ({ key, name: key, shape, fill: '#FDE047', border: '#000', borderWidth: 2, radius: 8, text: '#000', weight: 500, icon: null, meaning: '' })
const registry = { nodes: { key_step: spec('key_step'), callout: spec('callout'), group_box: spec('group_box', 'group') }, connectors: {} } as unknown as Registry
const n = (id: string, typeKey = 'key_step', extra: Partial<CompiledNode> = {}) => ({ id, typeKey, x: 0, y: 0, w: 220, h: 40, title: `Step ${id}`, details: '', links: [], condition: [], ...extra }) as CompiledNode

test('only real steps can be marked', () => {
  assert.equal(isTrackable(registry.nodes.key_step), true)
  assert.equal(isTrackable(registry.nodes.callout), false)
  assert.equal(isTrackable(registry.nodes.group_box), false)
  assert.equal(isTrackable(undefined), false)
  assert.equal(isStepStatus('done'), true)
  assert.equal(isStepStatus('not_started'), false)
})

test('progress counts steps that apply, ignores notes, groups, faded steps and marks on steps that are gone', () => {
  const graph = { nodes: [n('a'), n('b'), n('c'), n('d'), n('note', 'callout'), n('g', 'group_box')] } as unknown as CompiledGraph
  const marks = new Map<string, StepStatus>([['a', 'done'], ['b', 'in_progress'], ['c', 'skipped'], ['gone', 'done'], ['note', 'done']])
  assert.deepEqual(progressCounts(graph, registry, marks), { done: 1, in_progress: 1, skipped: 1, not_started: 1, total: 4 })
  // A faded step is not the student's: it leaves both the total and its mark.
  assert.deepEqual(progressCounts(graph, registry, marks, new Set(['a', 'd'])), { done: 0, in_progress: 1, skipped: 1, not_started: 0, total: 2 })
})

test('each status has its own icon and colour', () => {
  const all = ['done', 'in_progress', 'skipped', 'not_started'].map((s) => statusIconSvg(s as never, 10, 10))
  assert.equal(new Set(all).size, 4)
  assert.match(all[0]!, /fill="#15803D"/)
  assert.match(all[1]!, /#2563EB/)
})

test('a marked step gets its status icon on the top border and nothing inside, so its text is laid out as before', () => {
  const step = n('a')
  const plain = renderNode(step, registry.nodes.key_step)
  const done = renderNode(step, registry.nodes.key_step, { status: 'done' })
  const doing = renderNode(step, registry.nodes.key_step, { status: 'in_progress' })
  const skipped = renderNode(step, registry.nodes.key_step, { status: 'skipped' })
  assert.doesNotMatch(plain, /rm-status/)
  for (const marked of [done, doing, skipped]) assert.match(marked, /class="rm-status"/)
  // The icon is centred on the step's top-right corner (x = 0, w = 220, y = 0), so most of it hangs over the border.
  assert.match(done, /class="rm-status"><circle cx="220" cy="0"/)
  // Not faded and no bolder border: only the icon is added (and the strike on a skipped title).
  for (const marked of [done, doing, skipped]) assert.doesNotMatch(marked, /opacity=/)
  assert.match(skipped, /line-through/)
  assert.doesNotMatch(done, /line-through/)
  // Only a skipped step has a dashed border (a plain key step has a solid one).
  assert.match(skipped, /<rect[^>]*stroke-dasharray="6 4"/)
  for (const solid of [plain, done, doing]) assert.doesNotMatch(solid, /stroke-dasharray/)
  const withoutIcon = (svg: string) => svg.replace(/<g class="rm-status">.*?<\/g>/, '').replace(/;text-decoration:line-through/g, '').replace(/ stroke-dasharray="6 4"/g, '')
  for (const marked of [done, doing, skipped]) assert.equal(withoutIcon(marked), plain)
  assert.equal(renderNode(n('g', 'group_box'), registry.nodes.group_box, { status: 'done' }), renderNode(n('g', 'group_box'), registry.nodes.group_box))
  assert.match(renderNode(step, registry.nodes.key_step, { status: 'done', dim: true }), /opacity="0\.35"/)
})

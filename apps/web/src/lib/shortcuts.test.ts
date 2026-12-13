import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findConflicts, type Registry } from '@purratrix/graph-core'
import { BROWSER_COMBOS, COMBO_PATTERN, RESERVED, SHORTCUTS, codedBindings, combosOf, matches, parseCombo, shortcutConflicts, usableChords, type Scope } from './shortcuts.ts'

const key = (k: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods })

/** The combo as a single comparable string on a platform: Mod is spelt out so Ctrl+Z on Windows and Cmd+Z on a Mac are the same thing there. */
const norm = (c: string) => {
  const p = parseCombo(c)
  return `${p.mod ? 'Mod+' : ''}${p.ctrl ? 'Ctrl+' : ''}${p.alt ? 'Alt+' : ''}${p.shift ? 'Shift+' : ''}${p.key}`
}

test('every combo uses the one canonical spelling', () => {
  for (const s of SHORTCUTS) for (const c of [...s.combos, ...(s.otherCombos ?? [])]) assert.match(c, COMBO_PATTERN, `${s.id}: "${c}"`)
})

test('ids are unique', () => {
  const ids = SHORTCUTS.map((s) => s.id)
  assert.equal(new Set(ids).size, ids.length)
})

for (const scope of ['editor', 'viewer'] as Scope[]) {
  for (const isMac of [true, false]) {
    test(`no two ${scope} shortcuts share keys (${isMac ? 'Mac' : 'other'})`, () => {
      const seen = new Map<string, string>()
      for (const s of SHORTCUTS.filter((x) => x.scopes.includes(scope) && !x.pointer)) {
        for (const c of combosOf(s, isMac)) {
          const n = `${s.context ?? 'canvas'}|${norm(c)}`
          const other = seen.get(n)
          assert.ok(!other || other === s.id, `${n} is used by both "${other}" and "${s.id}"`)
          seen.set(n, s.id)
        }
      }
    })
  }

  test(`${scope} shortcuts avoid the browser's keys and the reserved ones`, () => {
    for (const s of SHORTCUTS.filter((x) => x.scopes.includes(scope) && !x.pointer)) {
      for (const c of [...s.combos, ...(s.otherCombos ?? [])]) {
        assert.ok(!BROWSER_COMBOS.includes(c), `${s.id}: ${c} belongs to the browser`)
        assert.ok(!RESERVED[scope].includes(c), `${s.id}: ${c} is reserved`)
      }
    }
  })
}

test('matches is exact about modifiers', () => {
  assert.ok(matches(key('z', { ctrlKey: true }), 'undo', false))
  assert.ok(!matches(key('z', { ctrlKey: true, shiftKey: true }), 'undo', false))
  assert.ok(matches(key('Z', { ctrlKey: true, shiftKey: true }), 'redo', false))
  assert.ok(matches(key('y', { ctrlKey: true }), 'redo', false))
  assert.ok(!matches(key('y', { metaKey: true }), 'redo', true), 'Cmd+Y is not redo on a Mac')
  assert.ok(matches(key('z', { metaKey: true }), 'undo', true))
  assert.ok(!matches(key('z', { ctrlKey: true }), 'undo', true), 'Ctrl+Z is not undo on a Mac')
  assert.ok(!matches(key('v', { ctrlKey: true }), 'tool.select', false))
  assert.ok(matches(key('v'), 'tool.select', false))
  assert.ok(matches(key('?', { shiftKey: true }), 'help', false) && matches(key('?'), 'help', false))
  assert.ok(matches(key('ArrowRight'), 'step.next', false) && !matches(key('ArrowRight', { shiftKey: true }), 'step.next', false))
  assert.ok(matches(key(' '), 'step.open', false))
})

test('a key press matches at most one shortcut per scope', () => {
  const candidates = SHORTCUTS.flatMap((s) => combosOf(s, false)).filter((c) => !/Click|Scroll|Drag/.test(c))
  for (const scope of ['editor', 'viewer'] as Scope[]) {
    for (const c of candidates) {
      const p = parseCombo(c)
      const e = key(p.key === 'Space' ? ' ' : p.key.length === 1 ? p.key : p.key, { ctrlKey: p.mod, altKey: p.alt, shiftKey: p.shift })
      for (const context of [undefined, 'text', 'control']) {
        const hit = SHORTCUTS.filter((s) => s.scopes.includes(scope) && s.context === context && matches(e, s.id, false))
        assert.ok(hit.length <= 1, `${c} in ${scope} (${context ?? 'canvas'}) triggers ${hit.map((h) => h.id).join(', ')}`)
      }
    }
  }
})

const spec = (key: string, keyboardShortcut?: string | null) => ({ key, name: key, shape: 'rounded_box', fill: '#fff', border: '#000', borderWidth: 1, radius: 4, text: '#000', weight: 400, icon: null, meaning: '', keyboardShortcut })
const registryWith = (nodes: [string, string | null][], lines: [string, string | null][] = []): Registry =>
  ({ nodes: Object.fromEntries(nodes.map(([k, s]) => [k, spec(k, s)])), connectors: Object.fromEntries(lines.map(([k, s]) => [k, { key: k, name: k, color: '#000', width: 1, dash: null, keyboardShortcut: s }])) }) as Registry

test('built-in shortcuts on their own have no clashes, including with the leaders', () => {
  assert.deepEqual(shortcutConflicts(registryWith([])), [])
})

test('stored shortcuts do not clash with built-in ones, even when they use the same letters', () => {
  // T then V, H, R, D, E, A, F are fine: they are second presses after the leader, not shortcuts on their own.
  const reg = registryWith([['a', 'V'], ['b', 'H'], ['c', 'R'], ['d', 'D'], ['e', 'E']], [['route', 'A'], ['dotted', 'F']])
  assert.deepEqual(shortcutConflicts(reg), [])
  assert.deepEqual(Object.keys(usableChords(reg).nodes).sort(), ['D', 'E', 'H', 'R', 'V'])
})

test('a built-in shortcut on a leader key is found, as a clash with the stored shortcuts that follow it', () => {
  const stored = [{ id: 'node:key_step', zone: 'editor|canvas', seq: ['T', 'K'], leaderOf: 'leader.node' }]
  const withPlainT = [...codedBindings(false), { id: 'tool.text', zone: 'editor|canvas', seq: ['T'] }, ...stored]
  const found = findConflicts(withPlainT)
  assert.ok(found.some((c) => c.why === 'same' && [c.a, c.b].includes('leader.node') && [c.a, c.b].includes('tool.text')))
  assert.ok(found.some((c) => c.why === 'prefix' && c.a === 'tool.text' && c.b === 'node:key_step'))
})

test('two stored shortcuts on the same key are found, and only the first is used', () => {
  const reg = registryWith([['alpha', 'S'], ['beta', 'S'], ['gamma', 'G']])
  assert.ok(shortcutConflicts(reg).some((c) => c.why === 'same' && c.a.startsWith('node:') && c.b.startsWith('node:')))
  const { nodes, ignored } = usableChords(reg)
  assert.equal(nodes.G, 'gamma')
  assert.equal(Object.values(nodes).filter((k) => k === 'alpha' || k === 'beta').length, 0, 'neither of the clashing pair is used')
  assert.deepEqual(ignored.sort(), ['node:alpha', 'node:beta'])
})

test('a stored shortcut of the wrong shape is ignored', () => {
  const { nodes, ignored } = usableChords(registryWith([['a', 's'], ['b', 'Mod+S'], ['c', 'SS'], ['d', 'D']]))
  assert.deepEqual(nodes, { D: 'd' })
  assert.deepEqual(ignored.sort(), ['node:a', 'node:b', 'node:c'])
})

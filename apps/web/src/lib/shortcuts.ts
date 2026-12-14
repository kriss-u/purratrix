/**
 * Every keyboard shortcut in the app, declared once. The handlers ask `matches` instead of testing `e.key` themselves, the hover hints and the
 * shortcuts dialog are drawn from the same table, and `shortcuts.test.ts` fails if two shortcuts in a scope can be triggered by the same keys.
 *
 * A combo is written `[Mod+][Ctrl+][Alt+][Shift+]Key`, always in that order, so each shortcut has exactly one spelling:
 *   Mod   ⌘ on a Mac, Ctrl elsewhere        Ctrl  the literal Control key        Alt  Option on a Mac        Shift
 * Key is a letter or digit (written in capitals), a symbol such as `?`, or one of the names in `NAMED`.
 * Pointer shortcuts (`Shift+Click`, `Mod+Scroll`) are listed for the dialog but are not keys, so nothing matches them and they are not checked for clashes.
 *
 * @module
 */

import { LINE_LEADER, NODE_LEADER, STORED_SHORTCUT_PATTERN, findConflicts, type Binding, type Conflict, type Registry } from '@purratrix/graph-core'

/** Where a shortcut works: the roadmap editor, or the map readers see. */
export type Scope = 'editor' | 'viewer'

/** One shortcut: its keys, where it works, and what it does. */
export type Shortcut = {
  /** Its name in code, which handlers pass to `matches`. */
  id: string
  /** Where it works: the editor, the map viewer, or both. Clashes are only checked within one scope. */
  scopes: Scope[]
  /** Any one of these triggers it. */
  combos: string[]
  /** More combos that only count away from a Mac (Ctrl+Y for redo). */
  otherCombos?: string[]
  /** What it does, as the dialog and hover hints say it. */
  label: string
  /** The section of the dialog it appears in. */
  group: string
  /** Where in the page it applies; clashes are only checked within one context. Most work anywhere on the canvas (the default); some only act in a focused field or control. */
  context?: 'text' | 'control'
  /** A mouse or touch gesture with a key held, shown in the dialog only. */
  pointer?: true
}

/** Every shortcut, in the order the dialog lists them. */
export const SHORTCUTS: Shortcut[] = [
  { id: 'save', scopes: ['editor'], combos: ['Mod+S'], label: 'Save now, without waiting for the autosave', group: 'Editor: general' },
  { id: 'undo', scopes: ['editor'], combos: ['Mod+Z'], label: 'Undo', group: 'Editor: general' },
  { id: 'redo', scopes: ['editor'], combos: ['Mod+Shift+Z'], otherCombos: ['Mod+Y'], label: 'Redo', group: 'Editor: general' },
  { id: 'help', scopes: ['editor'], combos: ['?'], label: 'Show this list', group: 'Editor: general' },

  { id: 'selectAll', scopes: ['editor'], combos: ['Mod+A'], label: 'Select every node', group: 'Editor: selecting and editing' },
  { id: 'addToSelection', scopes: ['editor'], combos: ['Shift+Click', 'Mod+Click'], label: 'Add a node to the selection, or take it out', group: 'Editor: selecting and editing', pointer: true },
  { id: 'copy', scopes: ['editor'], combos: ['Mod+C'], label: 'Copy the selection', group: 'Editor: selecting and editing' },
  { id: 'cut', scopes: ['editor'], combos: ['Mod+X'], label: 'Cut the selection', group: 'Editor: selecting and editing' },
  { id: 'paste', scopes: ['editor'], combos: ['Mod+V'], label: 'Paste', group: 'Editor: selecting and editing' },
  { id: 'group', scopes: ['editor'], combos: ['Mod+G'], label: 'Group the selected nodes', group: 'Editor: selecting and editing' },
  { id: 'ungroup', scopes: ['editor'], combos: ['Mod+Shift+G'], label: 'Ungroup the selected group, keeping what is in it', group: 'Editor: selecting and editing' },
  { id: 'delete', scopes: ['editor'], combos: ['Delete', 'Backspace'], label: 'Delete the selection, or clear the selected start or end line', group: 'Editor: selecting and editing' },
  { id: 'groupModifier', scopes: ['editor'], combos: ['Alt+Drag'], label: 'Hold while dragging to select or move a group instead of the steps in it', group: 'Editor: selecting and editing', pointer: true },

  { id: 'tool.select', scopes: ['editor'], combos: ['V'], label: 'Select tool', group: 'Editor: moving around' },
  { id: 'tool.hand', scopes: ['editor'], combos: ['H'], label: 'Hand tool (drag to pan)', group: 'Editor: moving around' },
  { id: 'pan', scopes: ['editor'], combos: ['Space'], label: 'Hold to pan with either tool', group: 'Editor: moving around' },
  { id: 'zoom', scopes: ['editor'], combos: ['Mod+Scroll'], label: 'Zoom at the pointer', group: 'Editor: moving around', pointer: true },

  { id: 'connector.auto', scopes: ['editor'], combos: ['A'], label: 'Lines drawn from a connection point are chosen from the two steps (a route between key steps, dotted otherwise)', group: 'Editor: connectors' },
  { id: 'connector.route', scopes: ['editor'], combos: ['R'], label: 'Lines drawn from a connection point are routes', group: 'Editor: connectors' },
  { id: 'connector.dotted', scopes: ['editor'], combos: ['D'], label: 'Lines drawn from a connection point are dotted', group: 'Editor: connectors' },
  { id: 'connector.ends', scopes: ['editor'], combos: ['E'], label: 'A click on a connection point puts the route start or end there', group: 'Editor: connectors' },
  { id: 'leader.node', scopes: ['editor'], combos: [NODE_LEADER], label: "Then press a node type's own key to place that node (the keys show in the palette)", group: 'Editor: placing' },
  { id: 'leader.line', scopes: ['editor'], combos: [LINE_LEADER], label: "Then press a line's own key to draw that kind of line", group: 'Editor: placing' },
  { id: 'cancel', scopes: ['editor'], combos: ['Escape'], label: 'Drop the connector being drawn, put down an item picked from the palette, leave start and end picking, or let go of a selected line', group: 'Editor: text and cancelling' },
  { id: 'text.confirm', scopes: ['editor'], combos: ['Enter'], context: 'text', label: 'Finish editing a title and keep it', group: 'Editor: text and cancelling' },
  { id: 'text.cancel', scopes: ['editor'], combos: ['Escape'], context: 'text', label: 'Cancel a title edit and put the old title back', group: 'Editor: text and cancelling' },
  { id: 'control.activate', scopes: ['editor'], combos: ['Enter', 'Space'], context: 'control', label: 'Choose the focused option (such as a side in the side picker)', group: 'Editor: text and cancelling' },

  { id: 'step.prev', scopes: ['viewer'], combos: ['ArrowLeft'], label: 'Previous step along the route', group: 'Reading a map' },
  { id: 'step.next', scopes: ['viewer'], combos: ['ArrowRight'], label: 'Next step along the route (the start, if none is chosen yet)', group: 'Reading a map' },
  { id: 'step.open', scopes: ['viewer'], combos: ['Enter', 'Space'], context: 'control', label: 'Open the step that has focus', group: 'Reading a map' },
  { id: 'zoom.viewer', scopes: ['viewer'], combos: ['Mod+Scroll'], label: 'Zoom at the pointer', group: 'Reading a map', pointer: true },
  { id: 'help.viewer', scopes: ['viewer'], combos: ['?'], label: 'Show this list', group: 'Reading a map' },
  { id: 'fullscreen', scopes: ['viewer'], combos: ['F'], label: 'Turn full screen on or off', group: 'Reading a map' },
]

/**
 * Keys set aside for what is coming. No shortcut may use them on their own, so they are free when the feature arrives (none at present).
 */
export const RESERVED: Record<Scope, string[]> = { editor: [], viewer: [] }

/** Combos the browser or operating system keep for themselves; using one would be pre-empted or would fight the browser. */
export const BROWSER_COMBOS = ['Mod+W', 'Mod+T', 'Mod+N', 'Mod+Q', 'Mod+R', 'Mod+L', 'Mod+P', 'Mod+F', 'Mod+D', 'Mod+Shift+T', 'Mod+Shift+N']

/** The key names a combo may use, and what `KeyboardEvent.key` calls them (lowercased). */
const NAMED: Record<string, { event: string; show: string }> = {
  Escape: { event: 'escape', show: 'Esc' },
  Delete: { event: 'delete', show: 'Delete' },
  Backspace: { event: 'backspace', show: 'Backspace' },
  Enter: { event: 'enter', show: 'Enter' },
  Space: { event: ' ', show: 'Space' },
  ArrowLeft: { event: 'arrowleft', show: '←' },
  ArrowRight: { event: 'arrowright', show: '→' },
  Click: { event: '', show: 'Click' },
  Scroll: { event: '', show: 'Scroll' },
  Drag: { event: '', show: 'Drag' },
}

/** The only spelling a combo may have; the same pattern is meant for a database check constraint. */
export const COMBO_PATTERN = new RegExp(`^(Mod\\+)?(Ctrl\\+)?(Alt\\+)?(Shift\\+)?([A-Z0-9?]|${Object.keys(NAMED).join('|')})$`)

/** A combo taken apart. */
export type Parsed = {
  /** Whether it has Mod (⌘ on a Mac, Ctrl elsewhere). */
  mod: boolean
  /** Whether it has the literal Control key. */
  ctrl: boolean
  /** Whether it has Alt (Option on a Mac). */
  alt: boolean
  /** Whether it has Shift. */
  shift: boolean
  /** The key, as the combo spells it. */
  key: string
}

/** Takes a combo such as `Mod+Shift+Z` apart. */
export function parseCombo(combo: string): Parsed {
  const parts = combo.split('+')
  const key = parts.pop()!
  return { mod: parts.includes('Mod'), ctrl: parts.includes('Ctrl'), alt: parts.includes('Alt'), shift: parts.includes('Shift'), key }
}

/** The combos of a shortcut on this platform. */
export function combosOf(s: Shortcut, isMac: boolean): string[] {
  return isMac ? s.combos : [...s.combos, ...(s.otherCombos ?? [])]
}

/** The parts of a keyboard event that matching reads, so both DOM and React events fit. */
export type KeyEventLike = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>

const byId = new Map(SHORTCUTS.map((s) => [s.id, s]))

/** The shortcut with this id. Throws for an unknown id, so a typo fails at once. */
export function shortcut(id: string): Shortcut {
  const s = byId.get(id)
  if (!s) throw new Error(`Unknown shortcut: ${id}`)
  return s
}

/**
 * Whether this key press is the shortcut. The modifiers must match exactly (Mod+Z does not fire for Mod+Shift+Z), except Shift for a symbol key
 * such as `?`, which keyboards type with Shift to different degrees.
 */
export function matches(e: KeyEventLike, id: string, isMac: boolean): boolean {
  const s = shortcut(id)
  if (s.pointer) return false
  const mod = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
  // Ctrl is the literal Control key: on a Mac it is the one that is not Mod.
  const ctrl = isMac ? e.ctrlKey : false
  const pressed = e.key.toLowerCase()
  return combosOf(s, isMac).some((c) => {
    const p = parseCombo(c)
    const symbol = !/^[A-Z0-9]$/.test(p.key) && !NAMED[p.key]
    const want = NAMED[p.key]?.event ?? p.key.toLowerCase()
    if (pressed !== want) return false
    if (p.mod !== mod || p.ctrl !== ctrl || p.alt !== e.altKey) return false
    return symbol || p.shift === e.shiftKey
  })
}

/** A combo as separate keycaps: `Mod+Shift+Z` is ⌘ Shift Z on a Mac and Ctrl Shift Z elsewhere. */
export function comboParts(combo: string, isMac: boolean): string[] {
  const p = parseCombo(combo)
  return [p.mod && (isMac ? '⌘' : 'Ctrl'), p.ctrl && 'Ctrl', p.alt && (isMac ? '⌥ Option' : 'Alt'), p.shift && 'Shift', NAMED[p.key]?.show ?? p.key].filter((x): x is string => !!x)
}

/** A combo as short text for a hover hint: ⌘⇧Z on a Mac, Ctrl+Shift+Z elsewhere. */
export function comboText(combo: string, isMac: boolean): string {
  const parts = comboParts(combo, isMac).map((x) => (isMac ? x.replace('Shift', '⇧').replace('⌥ Option', '⌥') : x))
  return isMac ? parts.join('') : parts.join('+')
}

/** A label with its shortcut after it, for a button's hover hint: "Undo (Ctrl+Z)". */
export function hint(id: string, isMac: boolean, label?: string): string {
  const s = shortcut(id)
  return `${label ?? s.label} (${comboText(combosOf(s, isMac)[0]!, isMac)})`
}

/** Whether this is a Mac (or iPhone or iPad), read when a key is pressed. */
export function isMacNow(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
}

/** A combo in its one canonical spelling, as a single press in a binding. */
const press = (c: string): string => {
  const p = parseCombo(c)
  return `${p.mod ? 'Mod+' : ''}${p.ctrl ? 'Ctrl+' : ''}${p.alt ? 'Alt+' : ''}${p.shift ? 'Shift+' : ''}${p.key}`
}

/** The built-in shortcuts as bindings, one per combo (pointer gestures are not keys, so they are left out). */
export function codedBindings(isMac: boolean): Binding[] {
  return SHORTCUTS.filter((s) => !s.pointer).flatMap((s) => s.scopes.flatMap((scope) => combosOf(s, isMac).map((c) => ({ id: s.id, zone: `${scope}|${s.context ?? 'canvas'}`, seq: [press(c)] }))))
}

/** The shortcuts stored with the registry as bindings: a leader, then the stored key. */
export function storedBindings(registry: Registry): Binding[] {
  const out: Binding[] = []
  for (const n of Object.values(registry.nodes)) if (n.keyboardShortcut) out.push({ id: `node:${n.key}`, zone: 'editor|canvas', seq: [NODE_LEADER, n.keyboardShortcut], leaderOf: 'leader.node' })
  for (const c of Object.values(registry.connectors)) if (c.keyboardShortcut) out.push({ id: `line:${c.key}`, zone: 'editor|canvas', seq: [LINE_LEADER, c.keyboardShortcut], leaderOf: 'leader.line' })
  return out
}

/** Every pair of shortcuts, built-in or stored, that cannot both work, on either kind of keyboard. Stored ones are checked against the built-in ones and each other. */
export function shortcutConflicts(registry: Registry): Conflict[] {
  const seen = new Set<string>()
  const out: Conflict[] = []
  for (const isMac of [true, false]) {
    for (const c of findConflicts([...codedBindings(isMac), ...storedBindings(registry)])) {
      const k = `${c.a}|${c.b}|${c.why}`
      if (!seen.has(k)) {
        seen.add(k)
        out.push(c)
      }
    }
  }
  return out
}

/** The stored shortcuts that can be used (see `usableChords`). */
export type UsableChords = {
  /** Node type keys, by the key pressed after the node leader. */
  nodes: Record<string, string>
  /** Connector type keys, by the key pressed after the line leader. */
  lines: Record<string, string>
  /** The ids of stored shortcuts left out because they are malformed or clash. */
  ignored: string[]
}

/**
 * The stored shortcuts that can be used: a stored key that is not one capital letter or digit, that is the same as another's, or that clashes with a built-in shortcut
 * is left out, and when two stored keys clash neither is used (nothing says which was meant), so a bad row in the registry can never take a key away from the editor.
 * `nodes` and `lines` map a stored key to the key of the node type or connector it picks.
 */
export function usableChords(registry: Registry): UsableChords {
  const bad = new Set(shortcutConflicts(registry).flatMap((c) => [c.a, c.b]))
  const nodes: Record<string, string> = {}
  const lines: Record<string, string> = {}
  const ignored: string[] = []
  const take = (id: string, into: Record<string, string>, key: string, shortcut?: string | null) => {
    if (!shortcut) return
    if (!STORED_SHORTCUT_PATTERN.test(shortcut) || bad.has(id) || into[shortcut]) ignored.push(id)
    else into[shortcut] = key
  }
  for (const n of Object.values(registry.nodes).sort((a, b) => a.key.localeCompare(b.key))) take(`node:${n.key}`, nodes, n.key, n.keyboardShortcut)
  for (const c of Object.values(registry.connectors).sort((a, b) => a.key.localeCompare(b.key))) take(`line:${c.key}`, lines, c.key, c.keyboardShortcut)
  return { nodes, lines, ignored }
}

import { DeadlineTypeSpec, DegreeLevelSpec, LEAD_CONNECTOR, LEGACY_MARKER_TYPES, type Attributes, type ConnectorSpec, type NodeSpec, type Registry } from '@purratrix/graph-core'

type Entry = { kind: string; key: string; state: string; spec: unknown; keyboardShortcut?: string | null }

/**
 * Converts the flat registry list from the API into the lookup maps the renderer expects, with the attributes conditions refer to (see toAttributes).
 */
export function buildRegistry(entries: Entry[], attributes: Attributes = {}): Registry {
  const registry: Registry = { nodes: {}, connectors: {}, deadlineTypes: {}, degreeLevels: {}, attributes }
  for (const entry of entries) {
    // Start and End used to be node types. They are start and end lines on steps now, so old registry rows are ignored.
    if (entry.kind === 'node' && LEGACY_MARKER_TYPES.includes(entry.key)) continue
    // Archived node types (condition and deadline, which are fields on a step, not types) are left out of the legend, editor and admin.
    if (entry.kind === 'node' && entry.state !== 'active') continue
    if (entry.kind === 'node') registry.nodes[entry.key] = { ...(entry.spec as NodeSpec), keyboardShortcut: entry.keyboardShortcut }
    if (entry.kind === 'connector') registry.connectors[entry.key] = { ...(entry.spec as ConnectorSpec), keyboardShortcut: entry.keyboardShortcut }
    if (entry.kind === 'degree_level' && entry.state === 'active') {
      const parsed = DegreeLevelSpec.safeParse(entry.spec)
      if (parsed.success) registry.degreeLevels![entry.key] = parsed.data
    }
    if (entry.kind === 'deadline_type' && entry.state === 'active') {
      const parsed = DeadlineTypeSpec.safeParse(entry.spec)
      if (parsed.success) registry.deadlineTypes![entry.key] = parsed.data
    }
  }
  // The dashed start and end line is built in, so it exists even before the registry is re-seeded.
  registry.connectors['lead'] ??= { ...LEAD_CONNECTOR, meaning: 'Where the route starts and ends' } as ConnectorSpec
  return registry
}

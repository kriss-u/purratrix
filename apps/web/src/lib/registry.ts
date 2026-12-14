import { DeadlineTypeSpec, PeriodSpec, LEAD_CONNECTOR, LEGACY_MARKER_TYPES, type Attributes, type ConnectorSpec, type NodeSpec, type Registry } from '@purratrix/graph-core'

/** A registry row as the API sends it. */
export type RegistryEntry = {
  /** `node`, `connector`, `period` or `deadline_type`. */
  kind: string
  /** Its key. */
  key: string
  /** `active` or `archived`. */
  state: string
  /** Its settings, unchecked as they arrive. */
  spec: unknown
  /** The key that picks it in the editor (after the leader key), if any. */
  keyboardShortcut?: string | null
}

/**
 * Converts the flat registry list from the API into the lookup maps the renderer expects, with the attributes conditions refer to (see toAttributes).
 */
export function buildRegistry(entries: RegistryEntry[], attributes: Attributes = {}): Registry {
  const registry: Registry = { nodes: {}, connectors: {}, deadlineTypes: {}, periods: {}, attributes }
  for (const entry of entries) {
    // Start and End used to be node types. They are start and end lines on steps now, so old registry rows are ignored.
    if (entry.kind === 'node' && LEGACY_MARKER_TYPES.includes(entry.key)) continue
    // Archived node types (condition and deadline, which are fields on a step, not types) are left out of the legend, editor and admin.
    if (entry.kind === 'node' && entry.state !== 'active') continue
    if (entry.kind === 'node') registry.nodes[entry.key] = { ...(entry.spec as NodeSpec), keyboardShortcut: entry.keyboardShortcut }
    if (entry.kind === 'connector') registry.connectors[entry.key] = { ...(entry.spec as ConnectorSpec), keyboardShortcut: entry.keyboardShortcut }
    // Periods and kinds of deadline come from their own tables; archived ones still name the terms and steps that use them.
    if (entry.kind === 'period') {
      const parsed = PeriodSpec.safeParse(entry.spec)
      if (parsed.success) registry.periods![entry.key] = { ...parsed.data, ...(entry.state !== 'active' && { archived: true }) }
    }
    if (entry.kind === 'deadline_type') {
      const parsed = DeadlineTypeSpec.safeParse(entry.spec)
      if (parsed.success) registry.deadlineTypes![entry.key] = { ...parsed.data, ...(entry.state !== 'active' && { archived: true }) }
    }
  }
  // The dashed start and end line is built in, so it exists even before the registry is re-seeded.
  registry.connectors['lead'] ??= { ...LEAD_CONNECTOR, meaning: 'Where the route starts and ends' } as ConnectorSpec
  return registry
}

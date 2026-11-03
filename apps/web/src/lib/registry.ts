import { LEAD_CONNECTOR, LEGACY_MARKER_TYPES, type ConnectorSpec, type NodeSpec, type Registry } from '@ecm/graph-core'

type Entry = { kind: string; key: string; state: string; spec: unknown }

/**
 * Converts the flat registry list from the API into the lookup maps the renderer expects.
 */
export function buildRegistry(entries: Entry[]): Registry {
  const registry: Registry = { nodes: {}, connectors: {} }
  for (const entry of entries) {
    // Start and End used to be node types. They are start and end lines on steps now, so old registry rows are ignored.
    if (entry.kind === 'node' && LEGACY_MARKER_TYPES.includes(entry.key)) continue
    if (entry.kind === 'node') registry.nodes[entry.key] = entry.spec as NodeSpec
    if (entry.kind === 'connector') registry.connectors[entry.key] = entry.spec as ConnectorSpec
  }
  // The dashed start and end line is built in, so it exists even before the registry is re-seeded.
  registry.connectors['lead'] ??= { ...LEAD_CONNECTOR, meaning: 'Where the route starts and ends' } as ConnectorSpec
  return registry
}

import { LEAD_CONNECTOR, MARKER_SPECS, type ConnectorSpec, type NodeSpec, type Registry } from '@ecm/graph-core'

type Entry = { kind: string; key: string; state: string; spec: unknown }

/**
 * Converts the flat registry list from the API into the lookup maps the renderer expects.
 */
export function buildRegistry(entries: Entry[]): Registry {
  const registry: Registry = { nodes: {}, connectors: {} }
  for (const entry of entries) {
    if (entry.kind === 'node') registry.nodes[entry.key] = entry.spec as NodeSpec
    if (entry.kind === 'connector') registry.connectors[entry.key] = entry.spec as ConnectorSpec
  }
  // Start, End and the dashed lead-in are built in, so they exist even before the registry is re-seeded.
  registry.nodes['start'] ??= MARKER_SPECS.start
  registry.nodes['end'] ??= MARKER_SPECS.end
  registry.connectors['lead'] ??= { ...LEAD_CONNECTOR, meaning: 'Where the route starts and ends' } as ConnectorSpec
  return registry
}

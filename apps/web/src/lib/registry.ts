import type { ConnectorSpec, NodeSpec, Registry } from '@ecm/graph-core'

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
  return registry
}

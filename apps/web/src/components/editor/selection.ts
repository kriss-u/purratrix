import type { FlowEdge, FlowNode } from './convert'

/**
 * What is selected on the canvas. With several nodes selected there is nothing single to inspect. Box-selecting a node also selects its
 * connectors, so a node wins; a lone connector is inspected only when no node is selected.
 */
export function getSelection(nodes: FlowNode[], edges: FlowEdge[]) {
  const selectedCount = nodes.filter((n) => n.selected).length
  const selectedNode = selectedCount === 1 ? nodes.find((n) => n.selected) : undefined
  const selectedEdges = edges.filter((e) => e.selected)
  const selectedEdge = selectedCount === 0 && selectedEdges.length === 1 ? selectedEdges[0] : undefined
  return { selectedCount, selectedNode, selectedEdgeCount: selectedEdges.length, selectedEdge }
}

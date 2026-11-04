import { useReactFlow } from '@xyflow/react'
import type { Dispatch, SetStateAction } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import type { FlowEdge, FlowNode, StageData, StepData } from '../convert'
import { isTypingTarget, newId, snapTo10 } from '../editorUtils'
import { parentOffset } from '../layout'

type Args = {
  nodes: FlowNode[]
  edges: FlowEdge[]
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
}

type Clip = { nodes: FlowNode[]; edges: FlowEdge[]; box: { x: number; y: number; w: number; h: number } }

/** Space left between the selection and what is pasted under it. */
const GAP = 20

/** Size of a node on the canvas. A stage bar is thin: `h` is its length whichever way it runs. */
function sizeOf(n: FlowNode) {
  if (n.data.kind === 'stage') {
    const d = n.data as StageData
    return (d.orientation ?? 'vertical') === 'vertical' ? { w: 2, h: d.h } : { w: d.h, h: 2 }
  }
  const d = n.data as StepData
  return { w: n.width ?? d.w, h: n.height ?? d.h }
}

/** The box around some nodes, in canvas coordinates. */
function boxOf(list: FlowNode[], byId: Map<string, FlowNode>) {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const n of list) {
    const o = parentOffset(n, byId)
    const s = sizeOf(n)
    x0 = Math.min(x0, n.position.x + o.x)
    y0 = Math.min(y0, n.position.y + o.y)
    x1 = Math.max(x1, n.position.x + o.x + s.w)
    y1 = Math.max(y1, n.position.y + o.y + s.h)
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/**
 * Copy, cut and paste for the selection, with Cmd/Ctrl+C, X and V. A copied group takes the steps inside it, and connectors between copied
 * steps come along. A paste lands under the selected steps, left edges lined up (or just below the copied ones when nothing is selected), and
 * the pasted steps become the selection, so pasting again stacks another copy under that one. Steps of shared blocks are left out: they
 * belong to the block, not to this roadmap.
 */
export function useClipboard({ nodes, edges, setNodes, setEdges }: Args) {
  const rf = useReactFlow<FlowNode, FlowEdge>()
  const clip = useRef<Clip | null>(null)

  /** The selected steps, with the steps inside selected groups, and the connectors that join two of them. */
  const gather = useCallback((): { picked: FlowNode[]; joining: FlowEdge[] } => {
    const take = new Set<string>()
    for (const n of nodes) if (n.selected && !(n.data.kind === 'step' && n.data.shared)) take.add(n.id)
    // Everything inside a selected group, at any depth.
    for (let grew = true; grew; ) {
      grew = false
      for (const n of nodes) {
        if (!take.has(n.id) && n.parentId && take.has(n.parentId) && !(n.data.kind === 'step' && n.data.shared)) {
          take.add(n.id)
          grew = true
        }
      }
    }
    const picked = nodes.filter((n) => take.has(n.id))
    return { picked, joining: edges.filter((e) => take.has(e.source) && take.has(e.target)) }
  }, [nodes, edges])

  const copy = useCallback((): boolean => {
    const { picked, joining } = gather()
    if (!picked.length) return false
    const byId = new Map(nodes.map((n) => [n.id, n]))
    clip.current = { nodes: picked, edges: joining, box: boxOf(picked, byId) }
    return true
  }, [gather, nodes])

  const cut = useCallback(() => {
    if (!copy()) return
    const { picked } = gather()
    void rf.deleteElements({ nodes: picked.map((n) => ({ id: n.id })) })
  }, [copy, gather, rf])

  const paste = useCallback(() => {
    const c = clip.current
    if (!c) return
    const byId = new Map(nodes.map((n) => [n.id, n]))
    const sel = nodes.filter((n) => n.selected)
    // Under the selection, left edges lined up. With nothing selected: just below where the copy came from.
    const target = sel.length ? boxOf(sel, byId) : c.box
    const dx = snapTo10(target.x - c.box.x)
    const dy = snapTo10(target.y + target.h + GAP - c.box.y)

    const ids = new Map(c.nodes.map((n) => [n.id, n.id.startsWith('stage:') ? `stage:${newId('st')}` : newId('n')]))
    const copied = new Set(c.nodes.map((n) => n.id))
    const fresh: FlowNode[] = c.nodes.map((n) => {
      const inside = !!n.parentId && copied.has(n.parentId)
      // A step inside a copied group keeps its place in it. Any other step lands on the canvas, so work out where it was.
      const o = inside ? { x: 0, y: 0 } : parentOffset(n, new Map(nodes.map((m) => [m.id, m])))
      const shift = inside ? { x: 0, y: 0 } : { x: dx, y: dy }
      const copyOf: FlowNode = {
        ...n,
        id: ids.get(n.id)!,
        parentId: inside ? ids.get(n.parentId!) : undefined,
        position: { x: n.position.x + o.x + shift.x, y: n.position.y + o.y + shift.y },
        selected: !inside,
        dragging: false,
      }
      if (n.data.kind === 'stage') {
        // A stage glued to a connector stays behind: the pasted one is a plain divider.
        const { connectorId: _c, at: _a, ...rest } = n.data as StageData
        return { ...copyOf, data: rest }
      }
      const d = n.data as StepData
      const raw = d.raw && typeof d.raw === 'object' ? { ...(d.raw as object), id: copyOf.id } : d.raw
      return { ...copyOf, data: { ...d, raw, startLine: undefined, endLine: undefined, dropTarget: undefined, editingLabel: undefined, content: { ...d.content, links: [...d.content.links] } } }
    })
    const joined: FlowEdge[] = c.edges.map((e) => ({
      ...e,
      id: newId('e'),
      source: ids.get(e.source)!,
      target: ids.get(e.target)!,
      selected: false,
      data: e.data && { ...e.data, via: e.data.via?.map((p) => ({ x: p.x + dx, y: p.y + dy })), glue: undefined },
    }))

    // A group comes before the steps inside it, which is the order the canvas needs.
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), ...fresh])
    setEdges((es) => [...es.map((e) => ({ ...e, selected: false })), ...joined])
  }, [nodes, setNodes, setEdges])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
      if (isTypingTarget(e.target)) return
      // Leave copying to the browser while words on the page are highlighted.
      if (window.getSelection()?.toString()) return
      const key = e.key.toLowerCase()
      if (key === 'c') {
        if (copy()) e.preventDefault()
      } else if (key === 'x') {
        if (gather().picked.length) {
          e.preventDefault()
          cut()
        }
      } else if (key === 'v') {
        if (clip.current) {
          e.preventDefault()
          paste()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [copy, cut, paste, gather])

  return { copy, cut, paste, canPaste: () => !!clip.current }
}

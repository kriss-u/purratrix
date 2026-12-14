import { useReactFlow } from '@xyflow/react'
import type { Dispatch, SetStateAction } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import { type FlowEdge, type FlowNode, type StageData, type StepData, parentOffset } from '../flow'
import { isTypingTarget, newId, snapTo10 } from '../editorUtils'
import { isMacNow, matches } from '@/lib/shortcuts'

/** What `useClipboard` needs from the editor. */
export type ClipboardArgs = {
  /** The canvas nodes. */
  nodes: FlowNode[]
  /** The canvas edges. */
  edges: FlowEdge[]
  /** Changes the canvas nodes. */
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  /** Changes the canvas edges. */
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
 * the pasted steps become the selection, so pasting again stacks another copy under that one.
 */
export function useClipboard({ nodes, edges, setNodes, setEdges }: ClipboardArgs) {
  const rf = useReactFlow<FlowNode, FlowEdge>()
  const clip = useRef<Clip | null>(null)

  /** The selected steps, with the steps inside selected groups, and the connectors that join two of them. */
  const gather = useCallback((): { picked: FlowNode[]; joining: FlowEdge[] } => {
    const take = new Set<string>()
    for (const n of nodes) if (n.selected) take.add(n.id)
    // Everything inside a selected group, at any depth.
    for (let grew = true; grew; ) {
      grew = false
      for (const n of nodes) {
        if (!take.has(n.id) && n.parentId && take.has(n.parentId)) {
          take.add(n.id)
          grew = true
        }
      }
    }
    const picked = nodes.filter((n) => take.has(n.id))
    return { picked, joining: edges.filter((e) => take.has(e.source) && take.has(e.target)) }
  }, [nodes, edges])

  /** Copies the selected nodes, with what is inside them and the connectors between them. Returns whether anything was selected. */
  const copy = useCallback((): boolean => {
    const { picked, joining } = gather()
    if (!picked.length) return false
    const byId = new Map(nodes.map((n) => [n.id, n]))
    clip.current = { nodes: picked, edges: joining, box: boxOf(picked, byId) }
    return true
  }, [gather, nodes])

  /** Copies the selection, then deletes it. */
  const cut = useCallback(() => {
    if (!copy()) return
    const { picked } = gather()
    void rf.deleteElements({ nodes: picked.map((n) => ({ id: n.id })) })
  }, [copy, gather, rf])

  /** Pastes a fresh copy, with new ids, under the selection, or just below where it was copied from when nothing is selected. */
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
      // A pasted copy of a linked step is its own step: it keeps the values it has and no longer follows the bucket.
      return { ...copyOf, data: { ...d, ref: undefined, overrides: undefined, startLine: undefined, endLine: undefined, dropTarget: undefined, editingLabel: undefined, content: { ...d.content, links: [...d.content.links] } } }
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
      const mac = isMacNow()
      const doCopy = matches(e, 'copy', mac)
      const doCut = matches(e, 'cut', mac)
      const doPaste = matches(e, 'paste', mac)
      if (!doCopy && !doCut && !doPaste) return
      if (isTypingTarget(e.target)) return
      // Leave copying to the browser while words on the page are highlighted.
      if (window.getSelection()?.toString()) return
      if (doCopy) {
        if (copy()) e.preventDefault()
      } else if (doCut) {
        if (gather().picked.length) {
          e.preventDefault()
          cut()
        }
      } else if (doPaste) {
        if (clip.current) {
          e.preventDefault()
          paste()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [copy, cut, paste, gather])

  return {
    copy,
    cut,
    paste,
    /** Whether anything has been copied. */
    canPaste: () => !!clip.current,
  }
}

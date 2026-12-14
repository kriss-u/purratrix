import { fitNodeWidth, minNodeHeight, type Registry, type Point } from '@purratrix/graph-core'
import type { Dispatch, SetStateAction } from 'react'
import { useCallback } from 'react'
import { CONTAINER_TYPES, MIN_FIT_W, defaultSize, edgeStyle, stageAnchor, stageCorner, type FlowEdge, type FlowNode, type StageData, type StepData, absBox, decoOf, fitGroups, groupNeeds, parentOffset, pushUpFrom } from '../flow'
import { isGroupType, newId } from '../editorUtils'

/** What `useNodeEdits` needs from the editor. */
export type NodeEditsArgs = {
  /** The node types, for sizing. */
  registry: Registry
  /** Whether sizes snap to the grid. */
  snap: boolean
  /** Changes the canvas nodes. */
  setNodes: Dispatch<SetStateAction<FlowNode[]>>
  /** Changes the canvas edges. */
  setEdges: Dispatch<SetStateAction<FlowEdge[]>>
}

/** The edits made to existing steps, stages and groups: patching their data, moving them between groups, and resizing them. */
export function useNodeEdits({ registry, snap, setNodes, setEdges }: NodeEditsArgs) {
  /** With "fit width" on, a step is as wide as its title needs (never narrower than its type's default width), so the title does not wrap. */
  const fitWidth = useCallback(
    (d: StepData): StepData => {
      if (!d.autoFit || CONTAINER_TYPES.includes(d.typeKey)) return d
      return { ...d, w: fitNodeWidth(d.content.title, registry.nodes[d.typeKey], MIN_FIT_W, decoOf(d, registry.attributes)) }
    },
    [registry],
  )

  /** Applies a partial update to a step's data and keeps the React Flow size and layer in step with it. */
  const patchStep = useCallback(
    (id: string, patch: Partial<StepData>) =>
      setNodes((ns) =>
        ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'step') return n
          const merged = fitWidth({ ...n.data, ...patch })
          // Never leave a shape smaller than its text needs.
          const data = { ...merged, h: Math.max(merged.h, minNodeHeight(merged.content.title, merged.w, registry.nodes[merged.typeKey], decoOf(merged, registry.attributes))) }
          return { ...n, data, width: data.w, height: data.h, zIndex: CONTAINER_TYPES.includes(data.typeKey) ? 0 : 1 }
        }),
      ),
    [setNodes, registry, fitWidth],
  )

  /** Changes what a step says. Its size follows its text unless it was resized by hand. */
  const patchContent = useCallback(
    (id: string, patch: Partial<StepData['content']>) =>
      setNodes((ns) =>
        ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'step') return n
          const content = { ...n.data.content, ...patch }
          const fitted = fitWidth({ ...n.data, content })
          // The shape follows its text: a longer title wraps onto more lines and grows it, a shorter one shrinks it back (down to the type's usual
          // height). Shapes resized by hand and containers keep their height, and never go below what the text needs.
          const needed = minNodeHeight(content.title, fitted.w, registry.nodes[fitted.typeKey], decoOf(fitted, registry.attributes))
          const follows = fitted.autoFit !== false && !CONTAINER_TYPES.includes(fitted.typeKey)
          const h = follows ? Math.max(needed, Math.min(fitted.h, defaultSize(fitted.typeKey)[1])) : Math.max(fitted.h, needed)
          return { ...n, width: fitted.w, height: h, data: { ...fitted, h } }
        }),
      ),
    [setNodes, registry, fitWidth],
  )

  /** Changes a stage. Turning it by hand stops it turning by itself. */
  const patchStage = useCallback(
    (id: string, patch: Partial<StageData>) =>
      setNodes((ns) =>
        ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'stage') return n
          const before = n.data.orientation ?? 'vertical'
          // Turning the bar by hand takes over from the automatic turning.
          const data = { ...n.data, ...patch, ...(patch.orientation !== undefined || patch.labelSide !== undefined || patch.at !== undefined ? { autoOrient: false } : {}) }
          // Turning the bar the other way keeps its start point where it was.
          const position = (data.orientation ?? 'vertical') === before ? n.position : stageCorner(stageAnchor(n.position, before), data.orientation)
          return { ...n, position, data }
        }),
      ),
    [setNodes],
  )

  /** Moves a node into a group, or out of every group with null, without moving it on the canvas. */
  const setParent = useCallback(
    (id: string, parentId: string | null) =>
      setNodes((ns) => {
        const child = ns.find((n) => n.id === id)
        if (!child) return ns
        const byId = new Map(ns.map((n) => [n.id, n]))
        const parent = parentId ? byId.get(parentId) : undefined
        // Positions are measured from the group a node is in, which may itself be in a group, so the canvas position adds up every group above it.
        const was = parentOffset(child, byId)
        const now = parent ? { x: parent.position.x + parentOffset(parent, byId).x, y: parent.position.y + parentOffset(parent, byId).y } : { x: 0, y: 0 }
        const moved: FlowNode = {
          ...child,
          parentId: parent?.id,
          position: { x: child.position.x + was.x - now.x, y: child.position.y + was.y - now.y },
        }
        // The node goes to the end, with everything inside it after it, because a group must come before the steps it holds.
        const inside = new Set([id])
        for (let grew = true; grew; ) {
          grew = false
          for (const n of ns) if (n.parentId && inside.has(n.parentId) && !inside.has(n.id)) (inside.add(n.id), (grew = true))
        }
        return [...ns.filter((n) => !inside.has(n.id)), moved, ...ns.filter((n) => inside.has(n.id) && n.id !== id)]
      }),
    [setNodes],
  )

  /** Takes a group away and leaves what was inside it where it is, in the group the removed one was in (if any). Connectors on the group itself go with it. */
  const ungroup = useCallback(
    (id: string) => {
      setNodes((ns) => {
        const g = ns.find((n) => n.id === id)
        if (!g || g.data.kind !== 'step' || !CONTAINER_TYPES.includes((g.data as StepData).typeKey)) return ns
        return ns
          .filter((n) => n.id !== id)
          .map((n) => (n.parentId === id ? { ...n, parentId: g.parentId, position: { x: n.position.x + g.position.x, y: n.position.y + g.position.y } } : n))
      })
      setEdges((es) => es.filter((e) => e.source !== id && e.target !== id))
    },
    [setNodes, setEdges],
  )

  /**
   * Puts the given nodes in a new group that just holds them (stages are left out), and returns its id. Nodes already inside
   * another of the given nodes keep their place there. The group goes in the group the nodes share, or on the canvas when they are in different ones.
   */
  const groupNodes = useCallback(
    (ids: string[]): string => {
      const gid = newId('n')
      setNodes((ns) => {
        const byId = new Map(ns.map((n) => [n.id, n]))
        const chosen = new Set(ids.filter((i) => { const n = byId.get(i); return n && n.data.kind === 'step' }))
        // Only the outermost of the chosen: a node whose group is also chosen goes along with it.
        const top = [...chosen].map((i) => byId.get(i)!).filter((n) => { for (let p = n.parentId; p; p = byId.get(p)?.parentId) if (chosen.has(p)) return false; return true })
        if (top.length === 0) return ns
        const boxes = top.map((n) => absBox(n, byId))
        const pad = 24
        const x0 = Math.min(...boxes.map((b) => b.x)) - pad
        const y0 = Math.min(...boxes.map((b) => b.y)) - pad - 16
        const x1 = Math.max(...boxes.map((b) => b.x + b.w)) + pad
        const y1 = Math.max(...boxes.map((b) => b.y + b.h)) + pad
        const parents = new Set(top.map((n) => n.parentId ?? ''))
        const parent = parents.size === 1 && top[0]!.parentId ? byId.get(top[0]!.parentId) : undefined
        const off = parent ? { x: parent.position.x + parentOffset(parent, byId).x, y: parent.position.y + parentOffset(parent, byId).y } : { x: 0, y: 0 }
        const w = Math.round(x1 - x0)
        const h = Math.round(y1 - y0)
        const group: FlowNode = {
          id: gid,
          type: 'step',
          position: { x: Math.round(x0 - off.x), y: Math.round(y0 - off.y) },
          parentId: parent?.id,
          width: w,
          height: h,
          zIndex: 0,
          selected: true,
          data: { kind: 'step', typeKey: 'group_box', anytime: false, autoFit: true, w, h, content: { title: '', details: '', links: [], condition: [], rule: null } },
        }
        const moved = new Set(top.map((n) => n.id))
        // Everything inside the moved nodes travels with them, after the group, so a group always comes before what it holds.
        const inside = new Set(moved)
        for (let grew = true; grew; ) {
          grew = false
          for (const n of ns) if (n.parentId && inside.has(n.parentId) && !inside.has(n.id)) (inside.add(n.id), (grew = true))
        }
        const kids = ns.filter((n) => inside.has(n.id)).map((n) => (moved.has(n.id) ? { ...n, selected: false, parentId: gid, position: { x: Math.round(absBox(n, byId).x - x0), y: Math.round(absBox(n, byId).y - y0) } } : n))
        return [...ns.filter((n) => !inside.has(n.id)).map((n) => (n.selected ? { ...n, selected: false } : n)), group, ...kids]
      })
      return gid
    },
    [setNodes],
  )

  /** Changes a connector's type. */
  const setConnector = useCallback(
    (id: string, key: string) =>
      setEdges((es) => es.map((e) => (e.id === id ? { ...e, data: { ...e.data, connectorKey: key }, style: edgeStyle(registry.connectors[key]) } : e))),
    [setEdges, registry],
  )

  /** Resizes a step to a box given in canvas coordinates. The steps inside a group are moved the other way, so they stay where they are. */
  const resizeNode = useCallback(
    (id: string, r: { x: number; y: number; w: number; h: number; fit?: boolean }) =>
      setNodes((ns) => {
        const self = ns.find((n) => n.id === id)
        if (!self || self.data.kind !== 'step') return ns
        const off = parentOffset(self, new Map(ns.map((n) => [n.id, n])))
        const rel = { x: Math.round(r.x - off.x), y: Math.round(r.y - off.y) }
        const dx = rel.x - self.position.x
        const dy = rel.y - self.position.y
        const w = Math.round(r.w)
        const h = Math.round(r.h)
        return ns.map((n) => {
          if (n.id === id) {
            // A group's title stays where it was on the canvas, like the steps inside it, so it moves the other way from the edge that moved.
            const tp = (n.data as StepData).titlePos ?? { x: 14, y: 10 }
            const titlePos = isGroupType((n.data as StepData).typeKey) && (dx || dy) ? { x: tp.x - dx, y: tp.y - dy } : (n.data as StepData).titlePos
            return { ...n, position: rel, width: w, height: h, data: { ...n.data, w, h, autoFit: r.fit ?? false, titlePos } }
          }
          if (n.parentId === id && (dx || dy)) return { ...n, position: { x: n.position.x - dx, y: n.position.y - dy } }
          return n
        })
      }),
    [setNodes],
  )

  /** Keeps room for a group's title at its top while the title is being typed. The group grows upward and what is above it gives way. */
  const labelEditing = useCallback(
    (id: string, on: boolean) => {
      setNodes((ns) => {
        const flagged = ns.map((n) => (n.id === id && n.data.kind === 'step' ? { ...n, data: { ...n.data, editingLabel: on || undefined } } : n))
        if (!on) return flagged
        // The group grows upward to make room for the title, and whatever was above it is pushed further up.
        const fitted = fitGroups(flagged, registry)
        const before = ns.find((n) => n.id === id)
        const after = fitted.find((n) => n.id === id)
        return before && after && after.position.y < before.position.y ? pushUpFrom(fitted, id) : fitted
      })
    },
    [setNodes, registry],
  )

  /** Double clicking a group's border: that side moves in to just what the steps inside (and the title) need. The steps stay where they are on the canvas. */
  const reclaimGroup = useCallback(
    (id: string, dir: 'n' | 's' | 'e' | 'w') =>
      setNodes((ns) => {
        const group = ns.find((n) => n.id === id)
        if (!group || group.data.kind !== 'step') return ns
        const g = group.data as StepData
        const need = groupNeeds(group, ns, registry, 16)
        if (!need) return ns
        let dx = 0
        let dy = 0
        let w = g.w
        let h = g.h
        const labelW = need.labeled ? need.labelW : 0
        if (dir === 'n') dy = Math.max(0, Math.round(need.y0))
        if (dir === 'w') dx = Math.max(0, Math.min(Math.round(need.x0), g.w - Math.max(labelW, 40)))
        if (dir === 's') h = Math.min(g.h, Math.round(need.y1))
        if (dir === 'e') w = Math.min(g.w, Math.max(Math.round(need.x1), Math.round(need.x0 + labelW)))
        w -= dx
        h -= dy
        if (!dx && !dy && w === g.w && h === g.h) return ns
        return ns.map((n) => {
          if (n.id === id) return { ...n, position: { x: n.position.x + dx, y: n.position.y + dy }, width: w, height: h, data: { ...g, w, h } }
          if (n.parentId === id && (dx || dy)) return { ...n, position: { x: n.position.x - dx, y: n.position.y - dy } }
          return n
        })
      }),
    [setNodes, registry],
  )

  /**
   * Changes a stage divider's length by dragging one end to a point. The other end stays where it is; a stage glued to a connector grows and
   * shrinks equally on both sides, since it stays centered on the connector.
   */
  const resizeStage = useCallback(
    (id: string, end: 'n' | 's' | 'w' | 'e', p: Point) =>
      setNodes((ns) =>
        ns.map((n) => {
          if (n.id !== id || n.data.kind !== 'stage') return n
          const d = n.data as StageData
          const vertical = (d.orientation ?? 'vertical') === 'vertical'
          const grid = (v: number) => (snap ? Math.round(v / 10) * 10 : Math.round(v))
          const MIN = 20
          const anchor = stageAnchor(n.position, d.orientation)
          // Position of the pointer along the bar, and where the bar starts along it.
          const along = vertical ? p.y : p.x
          const start = vertical ? anchor.y : anchor.x
          if (d.connectorId) {
            const mid = start + d.h / 2
            return { ...n, data: { ...d, h: Math.max(MIN, grid(Math.abs(along - mid) * 2)) } }
          }
          const atFarEnd = end === 's' || end === 'e'
          const newStart = atFarEnd ? start : Math.min(start + d.h - MIN, grid(along))
          const newH = atFarEnd ? Math.max(MIN, grid(along) - start) : start + d.h - newStart
          const position = stageCorner(vertical ? { x: anchor.x, y: newStart } : { x: newStart, y: anchor.y }, d.orientation)
          return { ...n, position, data: { ...d, h: newH } }
        }),
      ),
    [setNodes, snap],
  )

  return { patchStep, patchContent, patchStage, setParent, ungroup, groupNodes, setConnector, resizeNode, labelEditing, reclaimGroup, resizeStage }
}

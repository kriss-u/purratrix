import { SMALL_WEIGHT, measureText } from './text.ts'
import { type Pt } from './edges.ts'

type StageLike = { label: string; x: number; y: number; h: number; orientation?: 'vertical' | 'horizontal'; labelSide?: 'top' | 'right' | 'bottom' | 'left' }

const STAGE_BAR = 4

const STAGE_FONT = 14

/**
 * Where a stage divider's bar and label are drawn. The bar starts at (x, y) and runs `h` long, down for a vertical
 * stage and right for a horizontal one. The label goes below a vertical bar and left of a horizontal one unless a side is set.
 */
export function stageGeometry(stage: StageLike): {
  bar: { x: number; y: number; w: number; h: number }
  label: { x: number; y: number; anchor: 'start' | 'middle' | 'end' }
  side: 'top' | 'right' | 'bottom' | 'left'
} {
  const vertical = (stage.orientation ?? 'vertical') === 'vertical'
  const side = stage.labelSide ?? (vertical ? 'bottom' : 'left')
  const bar = vertical ? { x: stage.x - STAGE_BAR / 2, y: stage.y, w: STAGE_BAR, h: stage.h } : { x: stage.x, y: stage.y - STAGE_BAR / 2, w: stage.h, h: STAGE_BAR }
  const cx = bar.x + bar.w / 2
  const cy = bar.y + bar.h / 2
  const label =
    side === 'bottom' ? { x: cx, y: bar.y + bar.h + 22, anchor: 'middle' as const }
    : side === 'top' ? { x: cx, y: bar.y - 10, anchor: 'middle' as const }
    : side === 'right' ? { x: bar.x + bar.w + 12, y: cy + 5, anchor: 'start' as const }
    : { x: bar.x - 12, y: cy + 5, anchor: 'end' as const }
  return { bar, label, side }
}

/**
 * The right and bottom edge a stage needs, including its label, so the canvas is big enough to show it.
 */
export function stageBounds(stage: StageLike): { left: number; top: number; right: number; bottom: number } {
  const g = stageGeometry(stage)
  const textW = measureText(stage.label, STAGE_FONT, SMALL_WEIGHT)
  const labelLeft = g.label.anchor === 'start' ? g.label.x : g.label.anchor === 'middle' ? g.label.x - textW / 2 : g.label.x - textW
  const labelRight = g.label.anchor === 'start' ? g.label.x + textW : g.label.anchor === 'middle' ? g.label.x + textW / 2 : g.label.x
  return {
    left: Math.min(g.bar.x, labelLeft),
    top: Math.min(g.bar.y, g.label.y - 14),
    right: Math.max(g.bar.x + g.bar.w, labelRight),
    bottom: Math.max(g.bar.y + g.bar.h, g.label.y + 8),
  }
}

/**
 * Where a stage's start point (x, y) is when its bar is centered on a point of a connector.
 */
export function stageAtPoint(stage: { h: number; orientation?: 'vertical' | 'horizontal' }, p: Pt): Pt {
  return stage.orientation === 'horizontal' ? { x: p.x - stage.h / 2, y: p.y } : { x: p.x, y: p.y - stage.h / 2 }
}

/**
 * The center of a stage's bar, the point that sits on the connector it is glued to.
 */
export function stageCenter(stage: { x: number; y: number; h: number; orientation?: 'vertical' | 'horizontal' }): Pt {
  return stage.orientation === 'horizontal' ? { x: stage.x + stage.h / 2, y: stage.y } : { x: stage.x, y: stage.y + stage.h / 2 }
}

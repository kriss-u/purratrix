import { SMALL_WEIGHT, measureText } from './text.ts'
import { type Pt } from './edges.ts'
import type { Box, Side, Sides } from '../geometry.ts'

/** The fields of a stage that decide where it is drawn. Both a document's stages and compiled ones have them. */
export type StageLike = {
  /** The stage's name. */
  label: string
  /** Where the bar starts, from the left. */
  x: number
  /** Where the bar starts, from the top. */
  y: number
  /** The bar's length. */
  h: number
  /** Which way the bar runs. Left out, vertical. */
  orientation?: 'vertical' | 'horizontal'
  /** Which end the label sits at. Left out, the default for the orientation. */
  labelSide?: Side
}

/** Where a stage's bar and label are drawn (see `stageGeometry`). */
export type StageGeometry = {
  /** The bar's box. */
  bar: Box
  /** Where the label's text is anchored. */
  label: {
    /** The anchor's distance from the left. */
    x: number
    /** The text's baseline. */
    y: number
    /** Which part of the text sits at `x`, as SVG's `text-anchor`. */
    anchor: 'start' | 'middle' | 'end'
  }
  /** The side the label is on. */
  side: Side
}

const STAGE_BAR = 4

const STAGE_FONT = 14

/**
 * Where a stage divider's bar and label are drawn. The bar starts at (x, y) and runs `h` long, down for a vertical
 * stage and right for a horizontal one. The label goes below a vertical bar and left of a horizontal one unless a side is set.
 */
export function stageGeometry(stage: StageLike): StageGeometry {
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
export function stageBounds(stage: StageLike): Sides {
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
export function stageAtPoint(stage: Pick<StageLike, 'h' | 'orientation'>, p: Pt): Pt {
  return stage.orientation === 'horizontal' ? { x: p.x - stage.h / 2, y: p.y } : { x: p.x, y: p.y - stage.h / 2 }
}

/**
 * The center of a stage's bar, the point that sits on the connector it is glued to.
 */
export function stageCenter(stage: Pick<StageLike, 'x' | 'y' | 'h' | 'orientation'>): Pt {
  return stage.orientation === 'horizontal' ? { x: stage.x + stage.h / 2, y: stage.y } : { x: stage.x, y: stage.y + stage.h / 2 }
}

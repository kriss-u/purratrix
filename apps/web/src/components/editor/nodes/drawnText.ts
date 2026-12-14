import type { CSSProperties } from 'react'
import { hasDrawnIcon, plainWeight, type Box, type NodeSpec } from '@purratrix/graph-core'

/** The font a piece of text is really drawn in, read from the page, so editing it in place can use exactly the same one. */
export type DrawnFont = {
  /** The font family. */
  family: string
  /** The size, as CSS gives it (`14px`). */
  size: string
  /** The weight. */
  weight: string
  /** Normal or italic. */
  style: string
  /** The stretch. */
  stretch: string
  /** The colour: the SVG fill, or the CSS colour. */
  color: string
  /** The letter spacing. */
  letterSpacing: string
}

/** Reads the font an element is drawn in, or undefined without one. */
export function readFont(el: Element | null): DrawnFont | undefined {
  if (!el) return undefined
  const s = getComputedStyle(el)
  return { family: s.fontFamily, size: s.fontSize, weight: s.fontWeight, style: s.fontStyle, stretch: s.fontStretch, color: s.fill && s.fill !== 'none' ? s.fill : s.color, letterSpacing: s.letterSpacing }
}

/** Where the drawn title sits inside its node (the box around all of its lines), in the node's own pixels. */
export type TextBox = Box

/** Measures the drawn title inside a node's SVG, or undefined when it has none. */
export function readTextBox(root: Element | null): TextBox | undefined {
  const parts = [...(root?.querySelectorAll('.rm-title') ?? [])] as unknown as SVGGraphicsElement[]
  if (parts.length === 0) return undefined
  const boxes = parts.map((p) => p.getBBox())
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.width)) - x, h: Math.max(...boxes.map((b) => b.y + b.height)) - y }
}

/** The CSS that sets a font as it was read, caret colour included; nothing for no font. */
export const fontStyle = (f: DrawnFont | undefined): CSSProperties => (f ? { fontFamily: f.family, fontSize: f.size, fontWeight: f.weight, fontStyle: f.style, fontStretch: f.stretch, color: f.color, letterSpacing: f.letterSpacing, caretColor: f.color } : {})

/**
 * Where the in-place text sits: exactly over the drawn title and nowhere else, in the same font, size and color. The drawn title is
 * hidden while editing, so the text is replaced in place and the rest of the node (fill, border, icon) is untouched.
 */
export function editorStyle(spec: NodeSpec, w: number, tb: TextBox | undefined, drawn: DrawnFont | undefined): CSSProperties {
  const centered = spec.shape === 'chip' || spec.key === 'condition'
  const expectedSize = 14
  // The drawn size is used as read, unless it is far from what the drawing is built with (then something else is scaling it).
  const drawnSize = parseFloat(drawn?.size ?? '')
  const fontSizeValue = drawnSize > 0 && Math.abs(drawnSize - expectedSize) / expectedSize < 0.3 ? drawnSize : expectedSize
  // The font is set property by property, with the same numbers the drawing uses (never the font shorthand, which can reset them): pre-wrap
  // keeps the drawn line breaks, and geometricPrecision lays glyphs out at the widths the drawing uses.
  const base: CSSProperties = {
    position: 'absolute',
    margin: 0,
    padding: 0,
    boxSizing: 'border-box',
    background: 'transparent',
    outline: 'none',
    zIndex: 5,
    cursor: 'text',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    textRendering: 'geometricPrecision',
    fontKerning: 'normal',
    // The family is copied from the drawn title itself, so it is always the very same face. The size and weight below are set by number.
    fontFamily: drawn?.family ?? "var(--font-plex), 'IBM Plex Sans', system-ui, sans-serif",
    fontStyle: drawn?.style ?? 'normal',
    fontStretch: drawn?.stretch ?? 'normal',
    letterSpacing: drawn?.letterSpacing ?? 'normal',
    color: spec.text,
    caretColor: spec.text,
    fontSize: fontSizeValue,
    fontWeight: drawn?.weight ?? plainWeight(spec.weight),
    lineHeight: '20px',
  }
  const icon = hasDrawnIcon(spec) ? 28 : 0
  const avail = w - 28 - icon
  // A few pixels of slack so a drawn line never wraps again from rounding.
  const slack = 8
  // The text area is as wide as the drawing wraps to; its lines stay centered on the drawn title.
  const left = tb ? (centered ? tb.x + tb.w / 2 - avail / 2 : tb.x) : centered ? icon + 14 : 14 + icon
  const mid = tb ? tb.y + tb.h / 2 : undefined
  return { ...base, left: left - slack / 2, width: avail + slack, top: mid ?? '50%', transform: 'translateY(-50%)', textAlign: centered ? 'center' : 'left' }
}

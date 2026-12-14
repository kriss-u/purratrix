/** A point on the canvas, in pixels from its top left corner. */
export type Point = {
  /** Distance from the left. */
  x: number
  /** Distance from the top. */
  y: number
}

/** A size on the canvas, in pixels. */
export type Size = {
  /** Width. */
  w: number
  /** Height. */
  h: number
}

/** A box on the canvas: its top left corner and size, in pixels. */
export type Box = {
  /** Left edge. */
  x: number
  /** Top edge. */
  y: number
  /** Width. */
  w: number
  /** Height. */
  h: number
}

/** An amount for each side of a box, in pixels: a margin, or how far something sticks out. */
export type Sides = {
  /** Above the box. */
  top: number
  /** Right of the box. */
  right: number
  /** Below the box. */
  bottom: number
  /** Left of the box. */
  left: number
}

/** A side of a box: where a connector attaches, or where a label sits. */
export type Side = 'top' | 'right' | 'bottom' | 'left'

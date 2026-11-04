/**
 * Where a stage's top left corner sits for an anchor point (the top of a vertical bar, the left end of a horizontal one).
 */
export const stageCorner = (anchor: { x: number; y: number }, orientation: 'vertical' | 'horizontal' | undefined) =>
  orientation === 'horizontal' ? { x: anchor.x, y: anchor.y - 2 } : { x: anchor.x - 2, y: anchor.y }

/** The inverse of `stageCorner`. */
export const stageAnchor = (corner: { x: number; y: number }, orientation: 'vertical' | 'horizontal' | undefined) =>
  orientation === 'horizontal' ? { x: corner.x, y: corner.y + 2 } : { x: corner.x + 2, y: corner.y }



import type { Box, Point } from '../../geometry.ts'

export type { Box }

/** A point on the canvas (see `Point`), under the short name the layout code uses. */
export type Pt = Point

/** A rectangle on the canvas, the same shape as `Box`; layout code that tests overlaps uses this name. */
export type Rect = Box

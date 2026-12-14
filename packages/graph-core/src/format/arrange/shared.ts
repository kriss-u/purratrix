/** The most width a row of the route takes before it turns down to the next row. */
export const ROW_WIDTH = 1000

const snap10 = (v: number) => Math.round(v / 10) * 10

/** Where the layout put an item: its id and top left corner. */
export type Placed = {
  /** The item's id. */
  id: string
  /** Its left edge, in canvas pixels. */
  x: number
  /** Its top edge, in canvas pixels. */
  y: number
}

export type Box = { id: string; x: number; y: number; w: number; h: number }

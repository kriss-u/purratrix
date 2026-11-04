/** The most width a row of the route takes before it turns down to the next row. */
export const ROW_WIDTH = 1000

const snap10 = (v: number) => Math.round(v / 10) * 10

export type Placed = { id: string; x: number; y: number }

export type Box = { id: string; x: number; y: number; w: number; h: number }

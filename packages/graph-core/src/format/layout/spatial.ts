import { type Rect } from './types.ts'

/** An obstacle: a step or group's id and its box in canvas coordinates. */
export type Obstacle = { id: string; box: Rect }

/**
 * A uniform grid over a canvas's boxes, so "which boxes are near here" is answered by looking at a few cells instead of every box. Laying out a big canvas asks
 * that for every connector, and going through every box each time made the work grow with the square of the canvas.
 */
export class BoxIndex {
  private cells = new Map<number, Obstacle[]>()
  private cell: number

  constructor(items: Obstacle[], cell = 240) {
    this.cell = cell
    for (const o of items) {
      const [c0, r0, c1, r1] = this.span(o.box.x, o.box.y, o.box.x + o.box.w, o.box.y + o.box.h)
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.push(c, r, o)
    }
  }

  private span(x0: number, y0: number, x1: number, y1: number): [number, number, number, number] {
    return [Math.floor(x0 / this.cell), Math.floor(y0 / this.cell), Math.floor(x1 / this.cell), Math.floor(y1 / this.cell)]
  }

  private key(c: number, r: number) {
    // Cantor-style pairing of two integers (negative ones included) into one number.
    const a = c >= 0 ? 2 * c : -2 * c - 1
    const b = r >= 0 ? 2 * r : -2 * r - 1
    return a >= b ? a * a + a + b : a + b * b
  }

  private push(c: number, r: number, o: Obstacle) {
    const k = this.key(c, r)
    const list = this.cells.get(k)
    if (list) list.push(o)
    else this.cells.set(k, [o])
  }

  /**
   * Every box that touches the area `x0..x1, y0..y1` (and so possibly more than the ones that do, never fewer), once each, minus the ids in `exclude`.
   */
  near(x0: number, y0: number, x1: number, y1: number, exclude: Set<string>): Rect[] {
    const [c0, r0, c1, r1] = this.span(x0, y0, x1, y1)
    const seen = new Set<Obstacle>()
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        for (const o of this.cells.get(this.key(c, r)) ?? []) if (!exclude.has(o.id)) seen.add(o)
      }
    }
    return [...seen].map((o) => o.box)
  }
}

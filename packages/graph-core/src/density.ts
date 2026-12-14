/**
 * How much room an arrangement leaves, as three presets. `gap` is the space between two things that share a column, `connected` between a step and the one the
 * route leaves it for, `note` for a note under its step, `run` along a row, and `inner` between the steps inside a group.
 */
export type Density = 'compact' | 'balanced' | 'comfortable'

/** The density Format uses when an editor hasn't picked one. */
export const DEFAULT_DENSITY: Density = 'balanced'

/** One density preset: its name for the editor's menu, and the spacing it uses, in pixels. */
export type DensitySpec = {
  /** Which preset this is. */
  key: Density
  /** Its name in the editor's Format menu. */
  name: string
  /** A line under the name saying what it looks like. */
  hint: string
  /** The space between two things that share a column. */
  gap: number
  /** The space between a step and the next one along the route. */
  connected: number
  /** The space between a step and a note under it. */
  note: number
  /** The space between things along a row. */
  run: number
  /** The space between the steps inside a group. */
  inner: number
}

/** The density presets, in the order the editor lists them. */
export const DENSITIES: DensitySpec[] = [
  { key: 'compact', name: 'Compact', hint: 'Short connectors, the most on screen.', gap: 24, connected: 48, note: 32, run: 64, inner: 10 },
  { key: 'balanced', name: 'Balanced', hint: 'Medium connectors that read easily. The default.', gap: 36, connected: 72, note: 44, run: 90, inner: 18 },
  { key: 'comfortable', name: 'Comfortable', hint: 'Long connectors, roomy all round.', gap: 48, connected: 88, note: 56, run: 110, inner: 22 },
]

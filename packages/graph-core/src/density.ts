/**
 * How much room an arrangement leaves, as three presets. `gap` is the space between two things that share a column, `connected` between a step and the one the
 * route leaves it for, `note` for a note under its step, `run` along a row, and `inner` between the steps inside a group or a shared block.
 */
export type Density = 'compact' | 'balanced' | 'comfortable'

export const DEFAULT_DENSITY: Density = 'balanced'

export const DENSITIES: { key: Density; name: string; hint: string; gap: number; connected: number; note: number; run: number; inner: number }[] = [
  { key: 'compact', name: 'Compact', hint: 'Short connectors, the most on screen.', gap: 24, connected: 48, note: 32, run: 64, inner: 10 },
  { key: 'balanced', name: 'Balanced', hint: 'Medium connectors that read easily. The default.', gap: 36, connected: 72, note: 44, run: 90, inner: 18 },
  { key: 'comfortable', name: 'Comfortable', hint: 'Long connectors, roomy all round.', gap: 48, connected: 88, note: 56, run: 110, inner: 22 },
]

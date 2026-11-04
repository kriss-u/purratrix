import { shortDate, type Decorations } from '@ecm/graph-core'
import { type StepData } from '../convert'

/**
 * The text of a step's deadline chip, for working out how much room the step takes. A step that follows the roadmap's term has no date of its own,
 * and the layout does not know the term's dates, so it counts the chip as wide as a typical date (the widest are only a few pixels wider than the narrowest).
 */
export function decoOf(d: StepData): Decorations {
  return { condition: !!d.content.conditionText, deadlineLabel: deadlineLabelOf(d.content.deadline) }
}

export function deadlineLabelOf(deadline: { date?: string } | undefined): string | undefined {
  if (!deadline) return undefined
  return deadline.date ? shortDate(deadline.date) : 'Sep 30'
}

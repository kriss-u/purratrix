import { conditionPill, type Attributes } from '../../conditions.ts'
import { dueLabel } from '../../due.ts'
import { shortDate } from '../../terms.ts'
import type { Decorations } from '../../render/nodeFooter.ts'
import { type StepData } from '../convert/index.ts'

/**
 * What a step's footer shows, for working out how much room the step takes. A step that follows the roadmap's term has no date of its own,
 * and the layout does not know the term's dates, so it counts the row as wide as a typical date (the widest are only a few pixels wider than the narrowest).
 */
export function decoOf(d: StepData, attributes: Attributes = {}): Decorations {
  const due = d.content.due
  // The step a relative deadline counts from is drawn by its title, which the layout doesn't look up: it counts a title as long as the longest shown.
  const label = deadlineLabelOf(d.content.deadline) ?? (due ? dueLabel(due, 'x'.repeat(18)) : undefined)
  return { conditionText: conditionPill(d.content, attributes), deadlineLabel: label }
}

export function deadlineLabelOf(deadline: { date?: string } | undefined): string | undefined {
  if (!deadline) return undefined
  return deadline.date ? shortDate(deadline.date) : 'Sep 30'
}

import type { CompiledGraph } from './compile.ts'
import type { NodeSpec, Registry } from './render/types.ts'

/** What a student can mark a step as. A step with no mark is "not started"; that is the absence of a mark, so it is never stored. */
export const STEP_STATUSES = ['in_progress', 'done', 'skipped'] as const
/** A mark a student can put on a step. */
export type StepStatus = (typeof STEP_STATUSES)[number]
/** A step's status, counting no mark as `not_started`. */
export type StatusOrNone = StepStatus | 'not_started'

/** Each status's name, as readers see it. */
export const STATUS_NAMES: Record<StatusOrNone, string> = { not_started: 'Not started', in_progress: 'In progress', done: 'Done', skipped: 'Skipped' }

/** Whether a value is a mark a student can store: what to check input from the browser and rows from the database with. */
export function isStepStatus(value: unknown): value is StepStatus {
  return typeof value === 'string' && (STEP_STATUSES as readonly string[]).includes(value)
}

/** Node types that are notes or marks on a step, not steps a student does. */
const NOT_STEPS = new Set(['callout', 'condition', 'deadline'])

/** Whether a student can mark this kind of node: every step is, but groups, containers, notes and marks are not. */
export function isTrackable(spec: NodeSpec | undefined): boolean {
  return !!spec && spec.shape !== 'group' && spec.shape !== 'container' && !NOT_STEPS.has(spec.key)
}

/** The colour of each status, the same on the map, in the legend, on the buttons and in the progress card. */
export const STATUS_COLORS: Record<StatusOrNone, string> = { in_progress: '#2563EB', done: '#15803D', skipped: '#71717A', not_started: '#A1A1AA' }

/**
 * The icon of a status, centered on a point, as SVG markup, for the buttons that set it (never drawn inside a step on the map). Done is a solid circle
 * with a check, In progress a circle with its left half filled, Skipped a circle with a minus, each in the status's own colour unless `ink` says otherwise.
 * `paper` is what is behind it (the check is cut out of the circle in that colour).
 */
export function statusIconSvg(status: StatusOrNone, cx: number, cy: number, paper = '#fff', r = 9, ink = STATUS_COLORS[status]): string {
  switch (status) {
    case 'done':
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${ink}"/><path d="M${cx - r * 0.42} ${cy + r * 0.02}l${r * 0.3} ${r * 0.34} ${r * 0.58}-${r * 0.7}" stroke="${paper}" stroke-width="${r * 0.22}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    case 'in_progress': {
      const i = r - 1
      return `<circle cx="${cx}" cy="${cy}" r="${i}" fill="${paper}" stroke="${ink}" stroke-width="2"/><path d="M${cx} ${cy - i}A${i} ${i} 0 0 0 ${cx} ${cy + i}Z" fill="${ink}"/>`
    }
    case 'skipped':
      return `<circle cx="${cx}" cy="${cy}" r="${r - 1}" fill="${paper}" stroke="${ink}" stroke-width="1.8"/><path d="M${cx - r * 0.45} ${cy}h${r * 0.9}" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>`
    default:
      return `<circle cx="${cx}" cy="${cy}" r="${r - 1}" fill="none" stroke="${ink}" stroke-width="1.6"/>`
  }
}

/**
 * The status icon on a marked step, as SVG markup: the status's own icon on a white disc, centred on the step's top-right corner, so a quarter of it is
 * inside the step and the rest hangs over the border. It is on the border, not inside the step, so the step's own text is laid out exactly as it was.
 */
export function statusBadgeSvg(status: StepStatus, x: number, y: number, w: number): string {
  const r = 9
  const cx = x + w
  return `<g class="rm-status"><circle cx="${cx}" cy="${y}" r="${r + 2.5}" fill="#fff"/>${statusIconSvg(status, cx, y, '#fff', r)}</g>`
}

/** How many of a student's steps have each status (see `progressCounts`). */
export type ProgressCounts = {
  /** Steps marked done. */
  done: number
  /** Steps marked in progress. */
  in_progress: number
  /** Steps marked skipped. */
  skipped: number
  /** Steps with no mark. */
  not_started: number
  /** Every step that applies to the student. */
  total: number
}

/**
 * How far along a student is. Only steps count, and only the ones that apply to them: a step faded because it is not for them is not "not started",
 * it is not theirs. Marks on steps that no longer exist (a newer version dropped them) are ignored.
 */
export function progressCounts(graph: CompiledGraph, registry: Registry, marks: ReadonlyMap<string, StepStatus>, notForMe: ReadonlySet<string> = new Set()): ProgressCounts {
  const counts: ProgressCounts = { done: 0, in_progress: 0, skipped: 0, not_started: 0, total: 0 }
  for (const n of graph.nodes) {
    if (notForMe.has(n.id) || !isTrackable(registry.nodes[n.typeKey])) continue
    counts.total++
    counts[marks.get(n.id) ?? 'not_started']++
  }
  return counts
}

import { SMALL_WEIGHT, textStyle, esc, measureText, wrapText } from './text.ts'
import { iconSvg } from './icons.ts'

/**
 * The footer band inside the bottom of a step: its condition (an "IF" tag and wrapped text) and its deadline (a red diamond and the date), under a hairline.
 * It is part of the step's own rectangle, so a step with a footer is just taller. Nothing is drawn outside the box.
 */
export type Decorations = {
  /** The condition pill's text: who the step is for, then the author's note. */
  conditionText?: string
  /** The deadline row's text, after "Due". */
  deadlineLabel?: string
}

/** The colour of the deadline diamond. */
export const DEADLINE_COLOR = '#DC2626'

/** The widest a condition's text grows before it wraps. */
export const CONDITION_MAX_WIDTH = 260

const FONT = 11
const LINE = 14
const PAD_X = 14
/** Vertical padding inside the condition section, and the height of the deadline section. */
const COND_PAD = 7
const DEADLINE_H = 26
/** The room the "IF" tag takes at the start of the condition; the text starts after it. */
const TAG_W = 26
/** The narrowest a step with a condition can be. */
const COND_MIN_W = 120
/** The measuring table is rough, so text gets a little extra room to stay inside its box. */
const ROOM = 1.1
const DIAMOND_W = 8
const DIAMOND_GAP = 6

/** The footer's own colours, the same on any node fill: blue for the condition, red for the deadline. */
const COND_BG = '#DBEAFE'
const COND_INK = '#1E3A8A'
const COND_TAG = '#2563EB'
const DEADLINE_BG = '#FEE2E2'
const DEADLINE_INK = '#7F1D1D'

const deadlineText = (label: string) => `Due ${label}`

/** The lines a condition wraps to at a given step width. */
function conditionLines(text: string, w: number): string[] {
  return wrapText(text, Math.max(40, w - PAD_X * 2 - TAG_W) / ROOM, FONT, SMALL_WEIGHT)
}

function deadlineRowWidth(label: string): number {
  return DIAMOND_W + DIAMOND_GAP + measureText(deadlineText(label), FONT, SMALL_WEIGHT) * ROOM
}

function conditionHeight(deco: Decorations, w: number): number {
  return deco.conditionText ? conditionLines(deco.conditionText, w).length * LINE + COND_PAD * 2 : 0
}

/** The height of the footer for a step of width `w`; 0 when the step has neither a condition nor a deadline. */
export function footerHeight(deco: Decorations | undefined, w: number): number {
  if (!deco) return 0
  return conditionHeight(deco, w) + (deco.deadlineLabel ? DEADLINE_H : 0)
}

/** The narrowest a step can be and still hold its footer. */
export function footerMinWidth(deco: Decorations | undefined): number {
  if (!deco) return 0
  return Math.max(deco.deadlineLabel ? Math.ceil(deadlineRowWidth(deco.deadlineLabel) + PAD_X * 2) : 0, deco.conditionText ? COND_MIN_W : 0)
}

/** The width a step wants so its condition wraps no more than it has to (up to the limit), never less than the footer's minimum. */
export function footerWantedWidth(deco: Decorations | undefined): number {
  if (!deco?.conditionText) return footerMinWidth(deco)
  const lines = conditionLines(deco.conditionText, CONDITION_MAX_WIDTH)
  const widest = Math.max(...lines.map((l) => measureText(l, FONT, SMALL_WEIGHT))) * ROOM
  return Math.max(footerMinWidth(deco), Math.ceil(widest + TAG_W + PAD_X * 2))
}

/** A band of the given box whose bottom corners are rounded by `r` (and whose top corners are square). */
function band(x: number, y: number, w: number, h: number, r: number, roundBottom: boolean, fill: string): string {
  const k = roundBottom ? Math.min(r, h, w / 2) : 0
  return `<path d="M${x} ${y}H${x + w}V${y + h - k}${k ? `A${k} ${k} 0 0 1 ${x + w - k} ${y + h}H${x + k}A${k} ${k} 0 0 1 ${x} ${y + h - k}` : `V${y + h}H${x}`}Z" fill="${fill}"/>`
}

/**
 * The footer's drawing for a step whose box is at (x, y) with size w by h and corner radius r. It fills the bottom `footerHeight` of the box: a blue
 * section for the condition above a red one for the deadline. The caller draws the step's border over it.
 */
export function footerMarkup(deco: Decorations, x: number, y: number, w: number, h: number, r = 8): string {
  const fh = footerHeight(deco, w)
  if (!fh) return ''
  const rr = Math.min(r, 14)
  const top = y + h - fh
  const out: string[] = []
  let cursor = top
  if (deco.conditionText) {
    const ch = conditionHeight(deco, w)
    out.push(band(x, cursor, w, ch, rr, !deco.deadlineLabel, COND_BG))
    const lines = conditionLines(deco.conditionText, w)
    out.push(`<rect x="${x + PAD_X}" y="${cursor + COND_PAD + 1}" width="18" height="12" rx="3" fill="${COND_TAG}"/>`)
    out.push(`<text x="${x + PAD_X + 9}" y="${cursor + COND_PAD + 10}" text-anchor="middle" ${textStyle(8, 700)} fill="#fff" letter-spacing="0.5">IF</text>`)
    lines.forEach((line, i) => {
      out.push(`<text class="rm-condition" x="${x + PAD_X + TAG_W}" y="${cursor + COND_PAD + 10 + i * LINE}" ${textStyle(FONT, SMALL_WEIGHT)} fill="${COND_INK}">${esc(line)}</text>`)
    })
    cursor += ch
  }
  if (deco.deadlineLabel) {
    out.push(band(x, cursor, w, DEADLINE_H, rr, true, DEADLINE_BG))
    out.push(iconSvg('diamond', x + PAD_X + DIAMOND_W / 2, cursor + DEADLINE_H / 2, DEADLINE_COLOR))
    out.push(`<text class="rm-deadline" x="${x + PAD_X + DIAMOND_W + DIAMOND_GAP}" y="${cursor + DEADLINE_H / 2 + 4}" ${textStyle(FONT, SMALL_WEIGHT)} fill="${DEADLINE_INK}">${esc(deadlineText(deco.deadlineLabel))}</text>`)
  }
  return out.join('')
}

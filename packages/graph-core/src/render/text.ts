export const FONT = "'IBM Plex Sans', system-ui, sans-serif"

/**
 * The font of a piece of drawn text, as an inline style. It is a style, not attributes, because a page's own CSS (a reset that gives every element
 * `font: inherit`, for one) beats attributes and would quietly draw the text at some other size and weight. Inline styles win over such rules.
 */
/**
 * Text in the map is drawn in plain IBM Plex Sans (regular), not bold, whatever weight a node type asks for. The small text on pills, chips and
 * stage labels is a touch heavier (medium) so it stays readable at its size.
 */
export const PLAIN_WEIGHT = 400

/** The weight of the small text on pills, chips and stage labels (medium), heavier than plain so it stays readable at its size. */
export const SMALL_WEIGHT = 500

/** A weight no heavier than plain text's, for text that shouldn't shout even on a bold step. */
export const plainWeight = (w: number): number => Math.min(w, PLAIN_WEIGHT)

// In the app the font is loaded under a name of the framework's own, exposed as --font-plex, so that is tried first; the plain name is for anywhere else (an exported file).
const FONT_VAR = "var(--font-plex, 'IBM Plex Sans'), system-ui, sans-serif"

export const textStyle = (size: number, weight: number | string) => `style="font-family:${FONT_VAR};font-size:${size}px;font-weight:${weight}"`

/**
 * Escapes text for safe inclusion in SVG markup.
 */
export function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * Width of one character as a fraction of the font size, for IBM Plex Sans. Rough, but far closer than one flat average.
 */
function charWidth(ch: string): number {
  if (ch === ' ') return 0.27
  if (/[ilIj.,;:'|!]/.test(ch)) return 0.28
  if (/[ftr()[\]\-/]/.test(ch)) return 0.36
  if (/[mwMW@%]/.test(ch)) return 0.85
  if (/[A-Z]/.test(ch)) return 0.7
  if (/[0-9]/.test(ch)) return 0.6
  return 0.56
}

let measurer: ((text: string, fontSize: number, weight: number) => number) | null = null

/**
 * Lets the browser supply real text widths (from the loaded font) in place of the estimate below. Everything that wraps or
 * fits text then agrees with what the browser draws. Without it, such as when compiling on the server, the estimate is used.
 */
export function setTextMeasurer(fn: ((text: string, fontSize: number, weight: number) => number) | null): void {
  measurer = fn
}

/**
 * The pixel width of a line of text: measured by the browser when a measurer is set, estimated otherwise.
 */
export function measureText(text: string, fontSize: number, weight = 500): number {
  if (measurer) return measurer(text, fontSize, weight)
  let total = 0
  for (const ch of text) total += charWidth(ch)
  return total * fontSize * (weight >= 600 ? 1.04 : 1)
}

/**
 * Wraps text into lines that fit a pixel width. Words longer than a line are split so nothing overflows.
 */
export function wrapText(text: string, maxWidth: number, fontSize: number, weight = 500): string[] {
  const limit = Math.max(maxWidth, fontSize * 2)
  const lines: string[] = []
  let line = ''
  const push = () => {
    if (line) lines.push(line)
    line = ''
  }
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (measureText(next, fontSize, weight) <= limit) {
      line = next
      continue
    }
    push()
    if (measureText(word, fontSize, weight) <= limit) {
      line = word
      continue
    }
    for (const ch of word) {
      if (measureText(line + ch, fontSize, weight) > limit) push()
      line += ch
    }
  }
  push()
  return lines.length ? lines : ['']
}

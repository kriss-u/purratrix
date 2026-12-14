'use client'


/** Which way a stage's bar runs. */
export type Orientation = 'vertical' | 'horizontal'

/** The side of a stage's bar its label sits on. */
export type Side = 'top' | 'right' | 'bottom' | 'left'

/** A short form of the stage label for the small drawings. */
export const short = (label: string, max = 8) => {
  const t = label.trim() || 'Label'
  return t.length > max ? t.slice(0, max - 1) + '…' : t
}

/** The colour that marks the chosen option in the small drawings. */
export const ACCENT = '#2563EB'

const MUTED = '#71717a'

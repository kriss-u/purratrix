'use client'


export type Orientation = 'vertical' | 'horizontal'

export type Side = 'top' | 'right' | 'bottom' | 'left'

/** A short form of the stage label for the small drawings. */
export const short = (label: string, max = 8) => {
  const t = label.trim() || 'Label'
  return t.length > max ? t.slice(0, max - 1) + '…' : t
}

export const ACCENT = '#2563EB'

const MUTED = '#71717a'

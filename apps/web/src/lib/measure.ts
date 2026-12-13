'use client'

import { setTextMeasurer } from '@purratrix/graph-core'
import { useSyncExternalStore } from 'react'

/** Bumped whenever measuring changes (installed, or the fonts finished loading), so drawings made from measured text can redraw. */
let version = 0
const listeners = new Set<() => void>()
const bump = () => {
  version++
  listeners.forEach((l) => l())
}

let installed = false

/**
 * Makes text measuring use the page's real font, through a canvas, so wrapping and fitting match what is drawn.
 * Safe to call more than once. Does nothing on the server.
 */
export function installTextMeasurer(): void {
  if (installed || typeof document === 'undefined') return
  installed = true
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return
  // Lay glyphs out like the drawing does (unrounded advances), so measured widths match what is drawn.
  ;(ctx as CanvasRenderingContext2D & { textRendering?: string }).textRendering = 'geometricPrecision'
  const cache = new Map<string, number>()
  const family = () => getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif'
  setTextMeasurer((text, size, weight) => {
    const font = `${weight} ${size}px ${family()}`
    const key = `${font}|${text}`
    let w = cache.get(key)
    if (w === undefined) {
      ctx.font = font
      w = ctx.measureText(text).width
      cache.set(key, w)
    }
    return w
  })
  bump()
  // The font may still be loading at this point. Measure again once it is in.
  const remeasure = () => {
    cache.clear()
    bump()
  }
  const fonts = document.fonts
  if (!fonts) return
  // `fonts.ready` can resolve before the browser has asked for the page's font at all (it only fetches a face once text uses it),
  // which would leave the measurer on a fallback font's widths. So ask for the weights the map uses, and measure again whenever any font finishes loading.
  fonts.addEventListener('loadingdone', remeasure)
  const weights = [400, 500, 600, 700]
  void Promise.allSettled(weights.map((w) => fonts.load(`${w} 14px ${family()}`))).then(() => fonts.ready).then(remeasure)
}

/** Re-renders the caller when text measuring changes, for drawings that depend on it. */
export function useMeasureVersion(): number {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => version,
    () => 0,
  )
}

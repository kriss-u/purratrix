import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { fitTitle, setTextMeasurer } from '@purratrix/graph-core'

// The browser's real font is a little wider than the estimate the stored box sizes were fitted with.
afterEach(() => setTextMeasurer(null))

// A step is 14px text, 20px lines, 8px padding above and below: one line needs 28px, two need 48px.
const needed = (lines: number, fs: number) => ((lines - 1) * 20 + 12) * (fs / 14) + 16

test('a title that now wraps onto a second line is set smaller instead of spilling out of a one-line box', () => {
  // Every character is 0.6 of the font size wide: the title is 226.8px at 14px, so it does not fit the 220px it has.
  setTextMeasurer((text, size) => text.length * size * 0.6)
  const fit = fitTitle('Submit official transcripts', 220, 32, 14, 400)
  assert.equal(fit.lines.length, 1)
  assert.ok(fit.fontSize < 14 && fit.fontSize >= 10)
  assert.ok(needed(fit.lines.length, fit.fontSize) <= 32)
})

test('a title that fits is left at the normal size', () => {
  const fit = fitTitle('Apply', 200, 32, 14, 400)
  assert.deepEqual(fit, { lines: ['Apply'], fontSize: 14 })
})

test('a tall enough box keeps its two lines at the normal size', () => {
  const fit = fitTitle('Submit evaluated foreign transcript with translation', 180, 60, 14, 400)
  assert.equal(fit.lines.length, 2)
  assert.equal(fit.fontSize, 14)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LABELS, LabelsInput, labelsWith } from '@purratrix/graph-core'

test('a label with no stored value shows its default, and unknown or empty stored values are ignored', () => {
  const labels = labelsWith({ filterTop: 'College', filterRows: '', nope: 'x', browse: 7 })
  assert.equal(labels.filterTop, 'College')
  assert.equal(labels.filterRows, LABELS.filterRows.fallback)
  assert.equal(labels.browse, LABELS.browse.fallback)
  assert.equal('nope' in labels, false)
})

test('admins may set known labels to one short line, and empty puts the default back', () => {
  assert.deepEqual(LabelsInput.parse({ browse: '  Browse onboarding ', filterTop: '' }), { browse: 'Browse onboarding', filterTop: '' })
  assert.equal(LabelsInput.safeParse({ unknown: 'x' }).success, false)
  assert.equal(LabelsInput.safeParse({ browse: 'x'.repeat(41) }).success, false)
  assert.equal(LabelsInput.safeParse({ browse: 'two\nlines' }).success, false)
  assert.equal(LabelsInput.safeParse({ browse: 3 }).success, false)
})

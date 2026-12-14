import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanDescription, DESCRIPTION_MAX } from './description.ts'

test('a description left out keeps the saved one, and null or blank clears it', () => {
  assert.equal(cleanDescription(undefined), undefined)
  assert.equal(cleanDescription(null), null)
  assert.equal(cleanDescription('   \n  '), null)
})

test('a description is trimmed and keeps its line breaks, with Windows line endings made plain and tabs made spaces', () => {
  assert.equal(cleanDescription('a\tb'), 'a b')
  assert.equal(cleanDescription('  Runs in spring.\r\nApplications open in January.  '), 'Runs in spring.\nApplications open in January.')
})

test('a description that is too long or holds control characters is refused', () => {
  assert.equal(cleanDescription('x'.repeat(DESCRIPTION_MAX)), 'x'.repeat(DESCRIPTION_MAX))
  assert.throws(() => cleanDescription('x'.repeat(DESCRIPTION_MAX + 1)), { extensions: { code: 'BAD_USER_INPUT' } })
  assert.throws(() => cleanDescription('bell\u0007'), { extensions: { code: 'BAD_USER_INPUT' } })
})

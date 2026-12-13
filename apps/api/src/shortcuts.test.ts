import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { STORED_SHORTCUT_PATTERN } from '@purratrix/graph-core'

test("the database's shortcut check uses the same pattern as the editor", () => {
  const sql = readFileSync(new URL('../drizzle/0011_registry_shortcuts.sql', import.meta.url), 'utf8')
  assert.ok(sql.includes(`~ '${STORED_SHORTCUT_PATTERN.source}'`), `the migration should check keyboard_shortcut against ${STORED_SHORTCUT_PATTERN.source}`)
})

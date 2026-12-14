import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanRoles, permissionsFor } from './auth/rbac.ts'
import { safeNext } from './auth/redirect.ts'

test('roles: unknown names are dropped, known ones normalised and ordered', () => {
  assert.deepEqual(cleanRoles(['Admin', ' editor ', 'superuser', 42, null, 'admin']), ['editor', 'admin'])
  assert.deepEqual(cleanRoles([]), [])
})

test('permissions follow roles and nothing grants more than its role', () => {
  assert.deepEqual(permissionsFor([]), [])
  assert.deepEqual(permissionsFor(['editor']), ['content:write', 'assistant:run'])
  assert.deepEqual(permissionsFor(['admin']), ['content:write', 'users:manage', 'assistant:run'])
  assert.deepEqual(permissionsFor(['editor', 'admin']), ['content:write', 'users:manage', 'assistant:run'])
})

test('next: only same-site paths survive', () => {
  for (const ok of ['/', '/admin', '/programs/cse?tab=1', '/a/%2F%2Fb']) assert.equal(safeNext(ok), ok)
  for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', 'evil.example', '', '/\u0000x', '/a\nb', undefined, 42, `/${'a'.repeat(600)}`]) {
    assert.equal(safeNext(bad), '/', String(bad))
  }
})

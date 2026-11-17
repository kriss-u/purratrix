import SchemaBuilder from '@pothos/core'
import ScopeAuthPlugin from '@pothos/plugin-scope-auth'
import type { Context } from './context.js'

export const builder = new SchemaBuilder<{
  Context: Context
  DefaultFieldNullability: false
  AuthScopes: { editor: boolean; student: boolean }
  Scalars: { JSON: { Input: unknown; Output: unknown } }
}>({
  plugins: [ScopeAuthPlugin],
  defaultFieldNullability: false,
  scopeAuth: {
    authScopes: (ctx) => ({ editor: ctx.viewer?.role === 'editor', student: ctx.viewer?.role === 'student' }),
  },
})

builder.scalarType('JSON', {
  serialize: (value) => value,
  parseValue: (value) => value,
})

builder.queryType({})
builder.mutationType({})

import SchemaBuilder from '@pothos/core'
import ScopeAuthPlugin from '@pothos/plugin-scope-auth'
import { GraphQLError } from 'graphql'
import type { Context } from './context.js'
import type { Permission } from './auth/rbac.js'

/**
 * Every field that is not public names what it needs: `signedIn` for anything a member does to their own data, `can: '<permission>'` for the rest.
 * Checks are on permissions, never on role names (see auth/rbac.ts).
 */
export const builder = new SchemaBuilder<{
  Context: Context
  DefaultFieldNullability: false
  AuthScopes: { signedIn: boolean; can: Permission }
  Scalars: { JSON: { Input: unknown; Output: unknown } }
}>({
  plugins: [ScopeAuthPlugin],
  defaultFieldNullability: false,
  scopeAuth: {
    // Say "not signed in" and "not allowed" apart, so the web app can send the first to sign-in and show the second a 403.
    unauthorizedError: (_parent, context) =>
      new GraphQLError(context.viewer ? 'Not allowed' : 'Sign in first', { extensions: { code: context.viewer ? 'FORBIDDEN' : 'UNAUTHENTICATED' } }),
    authScopes: (ctx) => ({
      signedIn: !!ctx.viewer,
      can: (permission) => !!ctx.viewer?.permissions.includes(permission),
    }),
  },
})

builder.scalarType('JSON', {
  serialize: (value) => value,
  parseValue: (value) => value,
})

builder.queryType({})
builder.mutationType({})

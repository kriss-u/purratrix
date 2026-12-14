/**
 * The Pothos schema builder every GraphQL module adds to, with the authorization scopes and the `PublicID` and `JSON` scalars.
 *
 * @module
 */

import SchemaBuilder from '@pothos/core'
import ScopeAuthPlugin from '@pothos/plugin-scope-auth'
import { GraphQLError, Kind } from 'graphql'
import { env } from './env.ts'
import { decodeId, encodeId, reportRawIds, withholdRawIds } from './ids.ts'
import type { Context } from './context.ts'
import type { Permission } from './auth/rbac.ts'

/** The types Pothos builds the schema with. */
export type SchemaTypes = {
  /** What every resolver gets: the viewer, the request and the loaders. */
  Context: Context
  /** Fields are non-null unless they say otherwise. */
  DefaultFieldNullability: false
  /** What `authScopes` can ask for. */
  AuthScopes: {
    /** Any signed-in person. */
    signedIn: boolean
    /** A person whose roles grant this permission. */
    can: Permission
  }
  /** The custom scalars. */
  Scalars: {
    /** Any JSON value, such as a roadmap document. Checked with Zod where it is read. */
    JSON: {
      /** What clients send. */
      Input: unknown
      /** What resolvers return. */
      Output: unknown
    }
    /** A database id, encrypted for the outside (see ids.ts). Resolvers see the plain id. */
    PublicID: {
      /** The plain id resolvers receive. */
      Input: string
      /** The plain id resolvers return; it is encrypted on the way out. */
      Output: string
    }
  }
}

/**
 * Every field that is not public names what it needs: `signedIn` for anything a member does to their own data, `can: '<permission>'` for the rest.
 * Checks are on permissions, never on role names (see auth/rbac.ts).
 */
export const builder = new SchemaBuilder<SchemaTypes>({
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

const badId = () => new GraphQLError('Not a valid id', { extensions: { code: 'BAD_USER_INPUT' } })
const toDatabaseId = (value: unknown) => {
  const id = typeof value === 'string' ? decodeId(value) : null
  if (!id) throw badId()
  return id
}

/**
 * Every database id crosses the API as a PublicID (see ids.ts): encrypted on the way out, decrypted on the way in, so resolvers only see UUIDs
 * and clients never do. Use it for every id field and argument; the built-in ID scalar would pass a raw UUID through, and a test forbids it.
 * Serializing anything that is not a UUID throws, so a non-id value typed as PublicID fails loudly instead of being disguised.
 * It is not named ID because Pothos (4.18) cannot override that: buildScalar returns graphql-js's GraphQLID for the five built-in names and
 * drops any config registered for them, so builder.scalarType('ID', ...) would be silently ignored.
 *
 * TODO: on each Pothos upgrade, check whether builder.scalarType('ID', ...) now replaces the built-in serialization (build-cache.js,
 * buildScalar). If it does, rename PublicID to ID, drop the PublicID test in schema.test.ts and run codegen.
 */
builder.scalarType('PublicID', {
  description: 'An opaque id. Pass it back as given; its contents mean nothing outside this API.',
  serialize: (value) => encodeId(String(value)),
  parseValue: toDatabaseId,
  parseLiteral: (ast) => toDatabaseId(ast.kind === Kind.STRING ? ast.value : null),
})

/**
 * A raw UUID in a JSON response means a database id got past PublicID, for example inside a compiled graph. Outside production that fails the
 * request so a test or a developer sees it at once. In production the value is withheld and logged instead, so readers still get the page.
 */
builder.scalarType('JSON', {
  serialize: (value) =>
    withholdRawIds(value, (paths) => {
      if (env.NODE_ENV !== 'production') throw new Error(`A raw database id would have been sent in JSON at ${paths.join(', ')}`)
      reportRawIds(paths)
    }),
  parseValue: (value) => value,
})

builder.queryType({})
builder.mutationType({})

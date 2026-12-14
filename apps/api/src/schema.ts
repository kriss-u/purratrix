/**
 * The finished GraphQL schema, built from every module that adds to the builder.
 *
 * @module
 */

import { lexicographicSortSchema } from 'graphql'
import { builder } from './builder.ts'
// Importing these registers the types, queries and mutations on the builder.
import './graphql/refs.ts'
import './graphql/queries.ts'
import './graphql/mutations.ts'
import './graphql/assistant.ts'

/** The GraphQL schema, built from every module that adds to the builder, with its types sorted so schema.graphql diffs stay small. */
export const schema = lexicographicSortSchema(builder.toSchema())

import { lexicographicSortSchema } from 'graphql'
import { builder } from './builder.ts'
// Importing these registers the types, queries and mutations on the builder.
import './graphql/refs.ts'
import './graphql/queries.ts'
import './graphql/mutations.ts'
import './graphql/assistant.ts'

export const schema = lexicographicSortSchema(builder.toSchema())

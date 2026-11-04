import { lexicographicSortSchema } from 'graphql'
import { builder } from './builder.js'
// Importing these registers the types, queries and mutations on the builder.
import './graphql/refs.js'
import './graphql/queries.js'
import './graphql/mutations.js'

export const schema = lexicographicSortSchema(builder.toSchema())

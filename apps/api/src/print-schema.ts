/**
 * Writes schema.graphql from the Pothos schema, for the web app's codegen. Run by `pnpm codegen`.
 *
 * @module
 */

import { writeFileSync } from 'node:fs'
import { printSchema } from 'graphql'
import { schema } from './schema.ts'

writeFileSync(new URL('../schema.graphql', import.meta.url), printSchema(schema))

// Importing the schema loads modules that keep connections ready; nothing here needs them.
process.exit(0)

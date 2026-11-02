import { writeFileSync } from 'node:fs'
import { printSchema } from 'graphql'
import { schema } from './schema.js'

writeFileSync(new URL('../schema.graphql', import.meta.url), printSchema(schema))

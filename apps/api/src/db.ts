import { drizzle } from 'drizzle-orm/node-postgres'
import { env } from './env.ts'
import * as tables from './tables.ts'

/** The database, through Drizzle, with every table's types. One pool for the process. */
export const db = drizzle(env.DATABASE_URL, { schema: tables })
export * from './tables.ts'

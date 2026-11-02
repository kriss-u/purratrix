import { drizzle } from 'drizzle-orm/node-postgres'
import { env } from './env.js'
import * as tables from './tables.js'

export const db = drizzle(env.DATABASE_URL, { schema: tables })
export * from './tables.js'

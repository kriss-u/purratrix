import { drizzle } from 'drizzle-orm/node-postgres'
import { env } from './env.ts'
import * as tables from './tables.ts'

export const db = drizzle(env.DATABASE_URL, { schema: tables })
export * from './tables.ts'

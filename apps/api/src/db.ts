/**
 * The database connection, and every table (re-exported from tables.ts).
 *
 * @module
 */

import { drizzle } from 'drizzle-orm/node-postgres'
import { env } from './env.ts'
import * as tables from './tables.ts'

/** The database, through Drizzle, with every table's types. One pool for the process. */
export const db = drizzle(env.DATABASE_URL, { schema: tables })
export * from './tables.ts'

/**
 * Whether two types are the same, each assignable to the other. A hand-written row type (written out so each column can be documented) is checked
 * against its table with `Assert<Same<Row, typeof table.$inferSelect>>`, so a column added to the table without the type fails to compile.
 */
export type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
/** Fails to compile unless `T` is `true`. */
export type Assert<T extends true> = T

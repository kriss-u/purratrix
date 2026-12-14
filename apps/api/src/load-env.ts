/**
 * Loads the root .env for local runs. env.ts imports it first, so the settings are in place before they are read.
 *
 * @module
 */

import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

/**
 * Loads the repo root .env for local runs with dotenv (it never overrides variables already set, e.g. in Docker),
 * and derives DATABASE_URL from the POSTGRES_* variables (the password URL-encoded) when it is not set directly.
 */
dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true })
const user = process.env.POSTGRES_USER ?? 'purratrix'
const database = process.env.POSTGRES_DB ?? user
process.env.DATABASE_URL ??= `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(process.env.POSTGRES_PASSWORD ?? 'purratrix')}@${process.env.DB_HOST ?? 'localhost'}:${process.env.DB_PORT ?? '5432'}/${encodeURIComponent(database)}`

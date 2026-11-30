import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

/**
 * Loads the repo root .env for local runs with dotenv (it never overrides variables already set, e.g. in Docker),
 * and derives DATABASE_URL from POSTGRES_PASSWORD (URL-encoded) and DB_HOST so dev and prod share one password.
 */
dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true })
process.env.DATABASE_URL ??= `postgresql://ecm:${encodeURIComponent(process.env.POSTGRES_PASSWORD ?? 'ecm')}@${process.env.DB_HOST ?? 'localhost'}:5432/ecm`

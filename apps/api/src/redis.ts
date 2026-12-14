/**
 * Connections to Valkey, which holds sessions, rate limits, the job queue and run events.
 *
 * @module
 */

import { Redis } from 'ioredis'
import { env } from './env.ts'

/**
 * The shared connection to Valkey (or Redis). Sessions, rate limits and short-lived sign-in state live here.
 */
/** How to open a connection. */
export type RedisOptions = {
  /** How many times a command is retried while reconnecting; null retries for ever, which BullMQ requires. Defaults to 3. */
  maxRetriesPerRequest?: number | null
}

/** Opens a new connection; BullMQ needs connections of its own. */
export const newRedis = (options: RedisOptions = {}): Redis =>
  new Redis(env.REDIS_URL, {
    // Connect on first use, so scripts that only import the schema (print-schema) do not hold the process open.
    lazyConnect: true,
    enableAutoPipelining: true,
    maxRetriesPerRequest: options.maxRetriesPerRequest === undefined ? 3 : options.maxRetriesPerRequest,
  })

/** The connection everything else shares. */
export const redis = newRedis()

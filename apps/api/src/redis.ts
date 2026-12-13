import { Redis } from 'ioredis'
import { env } from './env.js'

/**
 * The shared connection to Valkey (or Redis). Sessions, rate limits and short-lived sign-in state live here.
 */
export const newRedis = (options: { maxRetriesPerRequest?: number | null } = {}) =>
  new Redis(env.REDIS_URL, {
    // Connect on first use, so scripts that only import the schema (print-schema) do not hold the process open.
    lazyConnect: true,
    enableAutoPipelining: true,
    maxRetriesPerRequest: options.maxRetriesPerRequest === undefined ? 3 : options.maxRetriesPerRequest,
  })

export const redis = newRedis()

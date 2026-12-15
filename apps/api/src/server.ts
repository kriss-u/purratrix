/**
 * The API server: Fastify with security headers, rate limits, CSRF checks on GraphQL, the sign-in and upload routes, health checks and a graceful
 * shutdown.
 *
 * @module
 */

// First, so the instrumentations are in place before Fastify, pg and ioredis load (see telemetry.ts).
import { stopTelemetry } from './telemetry.ts'
import cookie from '@fastify/cookie'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import { EnvelopArmorPlugin } from '@escape.tech/graphql-armor'
import { useCSRFPrevention } from '@graphql-yoga/plugin-csrf-prevention'
import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify'
import { NoSchemaIntrospectionCustomRule } from 'graphql'
import { createYoga, type Plugin } from 'graphql-yoga'
import { authRoutes } from './auth/routes.ts'
import { buildContext } from './context.ts'
import { db } from './db.ts'
import { env } from './env.ts'
import { onRawIdsWithheld } from './ids.ts'
import { redis } from './redis.ts'
import { uploadRoutes } from './sources/uploadRoute.ts'
import { mcpRoutes } from './mcp/route.ts'
import { reminderRoutes } from './reminders/route.ts'
import { scrubUrl } from './logging.ts'
import { mailEnabled } from './reminders/mail.ts'
import { startReminderWorker } from './reminders/queue.ts'
import { assistantEnabled } from './assistant/runs.ts'
import { startAssistantWorker } from './assistant/queue.ts'
import { schema } from './schema.ts'
import { graphqlTracing } from './graphql/tracing.ts'
import { observeQueues } from './metrics.ts'

const isProduction = env.NODE_ENV === 'production'
const publicOrigin = new URL(env.PUBLIC_URL).origin

const app = Fastify({
  logger: {
    level: env.LOG_LEVEL,
    // Session cookies and tokens must never reach the logs.
    redact: { paths: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'], censor: '[redacted]' },
    // Some addresses carry a secret (the calendar feed, unsubscribe links), so the logged URL has it taken out.
    serializers: { req: (req) => ({ method: req.method, url: scrubUrl(req.url), host: req.host, remoteAddress: req.ip, remotePort: req.socket?.remotePort }) },
  },
  // Trust exactly as many proxies as are really in front, so a client cannot pick its own IP for rate limiting with X-Forwarded-For.
  trustProxy: (_address: string, hop: number) => hop < env.TRUST_PROXY_HOPS,
  bodyLimit: 2 * 1024 * 1024,
  genReqId: () => randomUUID(),
  requestIdHeader: false,
})
// Only the paths are logged: the withheld value is a database id.
onRawIdsWithheld((paths) => app.log.error({ paths }, 'raw database id withheld from a response'))

await app.register(cookie)
await app.register(helmet, {
  // The API serves JSON and redirects, never a page, except GraphiQL in development.
  contentSecurityPolicy: isProduction ? { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] } } : false,
  crossOriginResourcePolicy: { policy: 'same-origin' },
  hsts: env.COOKIE_SECURE ? { maxAge: 63072000, includeSubDomains: true } : false,
})
await app.register(rateLimit, {
  global: true,
  max: 600,
  timeWindow: '1 minute',
  redis,
  nameSpace: 'rate-limit:',
  // Health checks come from the orchestrator, often many times a minute.
  allowList: (req) => req.url === '/healthz' || req.url === '/readyz',
})

/**
 * A browser sends Origin on every cross-site request that can change something. Anything that changes state and comes from another site is
 * refused, as a second line behind SameSite cookies and Yoga's CSRF check. Server-to-server calls (Next.js rendering, the provider's
 * back-channel logout) send no Origin and are not affected.
 */
app.addHook('onRequest', async (req, reply) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return
  const origin = req.headers.origin
  if (origin && origin !== publicOrigin) {
    req.log.warn({ origin }, 'cross-origin request refused')
    return reply.code(403).send({ error: 'forbidden_origin' })
  }
})

/** Refuses introspection unless it is turned on: the schema is not secret, but there is no reason to hand out a map of every mutation. */
const disableIntrospection: Plugin = {
  onValidate: ({ addValidationRule }) => {
    addValidationRule(NoSchemaIntrospectionCustomRule)
  },
}

const yoga = createYoga<{ req: FastifyRequest; reply: FastifyReply }>({
  schema,
  graphqlEndpoint: '/graphql',
  logging: false,
  graphiql: !isProduction,
  landingPage: false,
  // Unexpected errors become "Unexpected error." for clients; GraphQLErrors thrown on purpose keep their message.
  maskedErrors: { isDev: !isProduction },
  plugins: [
    graphqlTracing,
    // A request without a JSON content type or this header could have come from a plain HTML form on another site.
    useCSRFPrevention({ requestHeaders: ['x-graphql-yoga-csrf'] }),
    EnvelopArmorPlugin({
      maxDepth: { n: 12 },
      maxAliases: { n: 20 },
      maxDirectives: { n: 20 },
      maxTokens: { n: 4000 },
      costLimit: { maxCost: 10000 },
      blockFieldSuggestion: { enabled: isProduction },
    }),
    ...(env.GRAPHQL_INTROSPECTION ? [] : [disableIntrospection]),
  ],
  context: ({ req, reply }) => buildContext(req, reply),
})

app.route({
  url: '/graphql',
  method: ['GET', 'POST', 'OPTIONS'],
  handler: async (req, reply) => {
    const response = await yoga.handleNodeRequestAndResponse(req, reply, { req, reply })
    response.headers.forEach((value, key) => {
      reply.header(key, value)
    })
    reply.header('cache-control', 'no-store')
    reply.status(response.status)
    reply.send(response.body)
    return reply
  },
})

await app.register(authRoutes)
await app.register(uploadRoutes)
await app.register(mcpRoutes)
await app.register(reminderRoutes)

// Runs the assistant's queued runs here unless a separate worker does (see worker.ts).
const stopAssistant = assistantEnabled() && env.AI_WORKER ? startAssistantWorker() : null
// Sends deadline reminders once an hour when there is a mail server. Several processes may start it; one job an hour runs, wherever.
const stopReminders = mailEnabled() ? startReminderWorker() : null
observeQueues()

/** Liveness: the process is up. */
app.get('/healthz', async () => ({ ok: true }))

/** Readiness: the process can serve, because the database and Valkey answer. */
app.get('/readyz', async (_req, reply) => {
  try {
    await Promise.all([db.execute(sql`select 1`), redis.ping()])
    return { ok: true }
  } catch (error) {
    app.log.error({ err: error }, 'not ready')
    return reply.code(503).send({ ok: false })
  }
})

/** Stops taking requests, lets the ones in flight finish, then closes connections, so a rolling deploy drops nothing. */
async function shutdown(signal: string) {
  app.log.info({ signal }, 'shutting down')
  await app.close()
  await stopAssistant?.()
  await stopReminders?.()
  await redis.quit()
  await db.$client.end()
  await stopTelemetry()
  process.exit(0)
}
process.once('SIGTERM', () => void shutdown('SIGTERM'))
process.once('SIGINT', () => void shutdown('SIGINT'))

await app.listen({ port: env.PORT, host: env.HOST })

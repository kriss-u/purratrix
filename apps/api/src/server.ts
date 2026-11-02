import cookie from '@fastify/cookie'
import Fastify from 'fastify'
import { createYoga } from 'graphql-yoga'
import { buildContext } from './context.js'
import { env } from './env.js'
import { schema } from './schema.js'

const app = Fastify({ logger: true })
await app.register(cookie, { secret: env.SESSION_SECRET })

const yoga = createYoga<{ req: import('fastify').FastifyRequest; reply: import('fastify').FastifyReply }>({
  schema,
  graphqlEndpoint: '/graphql',
  logging: false,
  maskedErrors: process.env.NODE_ENV === 'production',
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
    reply.status(response.status)
    reply.send(response.body)
    return reply
  },
})

app.get('/healthz', async () => ({ ok: true }))

await app.listen({ port: env.PORT, host: '0.0.0.0' })

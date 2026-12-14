/**
 * The MCP endpoint and its OAuth discovery document, on when MCP_ENABLED is set.
 *
 * `POST /mcp` takes one JSON-RPC message with a bearer token. A request without a valid token gets a 401 pointing at the protected resource
 * metadata, which names the identity provider; MCP clients follow that to sign the person in and come back with a token. The server's Origin check
 * (server.ts) still applies, so a web page on another site can't drive it from a browser.
 *
 * @module
 */

import type { FastifyInstance, FastifyReply } from 'fastify'
import { env } from '../env.ts'
import { findUserBySubject } from '../users.ts'
import { bearerToken, challenge, resourceMetadata, verifyAccessToken } from './auth.ts'
import { ERRORS, handleMcp } from './protocol.ts'
import { agentServer } from './tools.ts'

/** What an agent needs to be allowed to do: edit roadmaps, and use the assistant, whose panel is where its proposals are reviewed. */
const NEEDED = ['content:write', 'assistant:run'] as const

/** A refusal before the request is read, as a JSON-RPC error with no id. */
const refuse = (reply: FastifyReply, status: number, message: string) => reply.code(status).send({ jsonrpc: '2.0', id: null, error: { code: ERRORS.invalidRequest, message } })

/** Registers `/mcp` and the protected resource metadata, when MCP is on. */
export async function mcpRoutes(app: FastifyInstance): Promise<void> {
  if (!env.MCP_ENABLED) return
  const server = agentServer('1', (error, tool) => app.log.error({ err: error, tool }, 'mcp tool failed'))

  // The metadata is public and the same for everyone; browser-based clients read it from another origin.
  const metadata = async (_req: unknown, reply: FastifyReply) => reply.header('cache-control', 'public, max-age=3600').header('access-control-allow-origin', '*').send(resourceMetadata())
  app.get('/.well-known/oauth-protected-resource', metadata)
  app.get('/.well-known/oauth-protected-resource/mcp', metadata)

  // The current revision has no GET stream, and there are no sessions to delete.
  const notAllowed = async (_req: unknown, reply: FastifyReply) => reply.code(405).header('allow', 'POST').send()
  app.get('/mcp', notAllowed)
  app.delete('/mcp', notAllowed)

  app.post('/mcp', { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }, async (req, reply) => {
    reply.header('cache-control', 'no-store')
    const token = bearerToken(req.headers.authorization)
    if (!token) return reply.code(401).header('www-authenticate', challenge()).send({ error: 'unauthorized' })
    let identity
    try {
      identity = await verifyAccessToken(token)
    } catch (e) {
      req.log.info({ reason: e instanceof Error ? e.message : 'unknown' }, 'mcp token refused')
      return reply.code(401).header('www-authenticate', challenge('invalid_token')).send({ error: 'invalid_token' })
    }
    const user = await findUserBySubject(identity.subject)
    if (!user) return refuse(reply, 403, 'This account has no Purratrix profile yet, or it is disabled. Sign in to Purratrix in a browser once, then try again.')
    if (!NEEDED.every((p) => user.permissions.includes(p))) return refuse(reply, 403, 'This account may not edit roadmaps with the assistant. Ask an admin for the editor role.')
    const lower = Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k.toLowerCase(), Array.isArray(v) ? v[0] : v]))
    const answer = await handleMcp(req.body, lower, server, user)
    reply.code(answer.status)
    return answer.body === undefined ? reply.send() : reply.type('application/json').send(answer.body)
  })
}

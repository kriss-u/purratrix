/**
 * The upload route for source files, outside GraphQL so its size limits are explicit.
 *
 * @module
 */

import multipart from '@fastify/multipart'
import type { FastifyInstance } from 'fastify'
import { GraphQLError } from 'graphql'
import { buildContext } from '../context.ts'
import { decodeId, encodeId } from '../ids.ts'
import { MAX_SOURCE_BYTES, SourceError } from './extract.ts'
import { addFileSource, sourceGraphQLError } from './sources.ts'

/**
 * POST /uploads/source?roadmapId=<public id>, with one file in a multipart form: adds it to the roadmap's sources. Files go through here rather than
 * GraphQL so their size limits are explicit. The same guards apply: the server's Origin check, a header a plain form on another site cannot send, a
 * session with content:write, and limits on the form.
 */
export async function uploadRoutes(app: FastifyInstance) {
  await app.register(multipart, { limits: { fileSize: MAX_SOURCE_BYTES, files: 1, fields: 0, parts: 1, fieldNameSize: 50, headerPairs: 50 } })
  app.post('/uploads/source', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    reply.header('cache-control', 'no-store')
    if (req.headers['x-purratrix-upload'] !== '1') return reply.code(400).send({ error: 'missing_header' })
    const { viewer } = await buildContext(req, reply)
    if (!viewer) return reply.code(401).send({ error: 'unauthenticated' })
    if (!viewer.permissions.includes('content:write')) return reply.code(403).send({ error: 'forbidden' })
    const roadmapId = decodeId(String((req.query as { roadmapId?: string }).roadmapId ?? ''))
    if (!roadmapId) return reply.code(400).send({ error: 'bad_roadmap' })
    if (!req.isMultipart()) return reply.code(415).send({ error: 'not_multipart' })
    try {
      const file = await req.file()
      if (!file) return reply.code(400).send({ error: 'no_file' })
      const bytes = await file.toBuffer().catch((e: { code?: string }) => {
        throw e.code === 'FST_REQ_FILE_TOO_LARGE' ? new SourceError('SOURCE_TOO_BIG') : e
      })
      const source = await addFileSource(roadmapId, viewer.id, { name: file.filename, contentType: file.mimetype, bytes: new Uint8Array(bytes) })
      return { source: { ...source, id: encodeId(source.id), fetchedAt: source.fetchedAt.toISOString() } }
    } catch (e) {
      const err = sourceGraphQLError(e)
      if (err instanceof GraphQLError) {
        const code = String(err.extensions.code)
        return reply.code(code === 'NOT_FOUND' ? 404 : code === 'SOURCE_TOO_BIG' ? 413 : 422).send({ error: code, message: err.message })
      }
      // A form that is cut off or malformed (a proxy gave up, the browser went away) is the client's problem, not a server error.
      const code = String((e as { code?: unknown }).code ?? '')
      if (code.startsWith('FST_') || code === 'ECONNRESET') return reply.code(400).send({ error: 'bad_upload' })
      throw e
    }
  })
}

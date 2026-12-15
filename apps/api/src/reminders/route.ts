/**
 * One-click unsubscribe (RFC 8058): mail clients that show an "Unsubscribe" button POST to the email's List-Unsubscribe address, with no browser
 * and no sign-in. The person's own click on a link in the email goes to the web app's page instead, which asks before doing anything, because mail
 * scanners follow links.
 *
 * @module
 */

import type { FastifyInstance } from 'fastify'
import { unsubscribe } from './links.ts'

/** Registers `POST /reminders/one-click?t=<token>`. */
export async function reminderRoutes(app: FastifyInstance): Promise<void> {
  // The body is `List-Unsubscribe=One-Click` as a form, or nothing; only the token in the address matters, so any small body is accepted unread.
  app.addContentTypeParser('*', { parseAs: 'string', bodyLimit: 4096 }, (_req, _body, done) => done(null, null))
  app.post('/reminders/one-click', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    await unsubscribe((req.query as Record<string, unknown>).t)
    // The same answer whether the token was known or not.
    return reply.code(200).send({ ok: true })
  })
}

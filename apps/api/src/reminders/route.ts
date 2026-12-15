/**
 * One-click unsubscribe (RFC 8058): mail clients that show an "Unsubscribe" button POST to the email's List-Unsubscribe address, with no browser
 * and no sign-in. The person's own click on a link in the email goes to the web app's page instead, which asks before doing anything, because mail
 * scanners follow links.
 *
 * @module
 */

import type { FastifyInstance } from 'fastify'
import { feedFor } from './feed.ts'
import { unsubscribe } from './links.ts'

/** Registers `POST /reminders/one-click?t=<token>` and the calendar feed, `GET /calendar/<token>.ics`. */
export async function reminderRoutes(app: FastifyInstance): Promise<void> {
  // The body is `List-Unsubscribe=One-Click` as a form, or nothing; only the token in the address matters, so any small body is accepted unread.
  app.addContentTypeParser('*', { parseAs: 'string', bodyLimit: 4096 }, (_req, _body, done) => done(null, null))
  app.post('/reminders/one-click', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    await unsubscribe((req.query as Record<string, unknown>).t)
    // The same answer whether the token was known or not.
    return reply.code(200).send({ ok: true })
  })

  // Calendar apps poll every few hours. The limit, per client, is far above that, and makes guessing addresses slower still than hopeless.
  app.get('/calendar/:file', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const file = String((req.params as Record<string, unknown>).file ?? '')
    const ics = file.endsWith('.ics') ? await feedFor(file.slice(0, -4)) : null
    if (!ics) return reply.code(404).send({ error: 'not_found' })
    return reply
      .header('content-type', 'text/calendar; charset=utf-8')
      .header('content-disposition', 'inline; filename="purratrix-deadlines.ics"')
      .header('cache-control', 'private, no-store')
      .header('x-robots-tag', 'noindex')
      .send(ics)
  })
}

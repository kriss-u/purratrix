/**
 * Liveness for an orchestrator: the web server is up and answering. It deliberately asks nothing of the API, so the web pods are not restarted
 * because the API or the database is down; that is the API's own readiness to report.
 *
 * @module
 */

/** Never cached or prerendered: each probe asks this process. */
export const dynamic = 'force-dynamic'

/** Answers 200 with a tiny body. */
export function GET(): Response {
  return new Response('ok', { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } })
}

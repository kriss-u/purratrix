/**
 * OpenTelemetry for the API and the worker: traces, metrics and logs over OTLP, only when OTEL_EXPORTER_OTLP_ENDPOINT is set. Otherwise nothing is
 * patched or started, and the metrics and spans the code records go nowhere at no cost.
 *
 * It must be the first import of an entry point (server.ts, worker.ts): the instrumentations patch pg, ioredis, pino and Fastify as they are first
 * loaded, so the SDK has to start before anything else imports them. It has no top-level await for the same reason: ES modules evaluate their imports
 * in order, but would carry on to the next import while this one awaited.
 *
 * Nothing secret is recorded. Addresses that carry a token (calendar feeds, unsubscribe links) are scrubbed as they are in the logs, Valkey commands are
 * recorded by name without their arguments (keys hold session ids), SQL is recorded with its placeholders only, and no request or response body,
 * header or GraphQL variable is recorded at all.
 *
 * @module
 */

import { basename } from 'node:path'
import { FastifyOtelInstrumentation } from '@fastify/otel'
import type { Span } from '@opentelemetry/api'
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http'
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis'
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg'
import { PinoInstrumentation } from '@opentelemetry/instrumentation-pino'
import { RuntimeNodeInstrumentation } from '@opentelemetry/instrumentation-runtime-node'
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici'
import { NodeSDK } from '@opentelemetry/sdk-node'
import { env } from './env.ts'
import { scrubUrl } from './logging.ts'

/** Requests that are only the orchestrator asking whether the process is alive, many times a minute: not worth a trace each. */
const PROBES = new Set(['/healthz', '/readyz'])
const isProbe = (url: string | undefined) => PROBES.has((url ?? '').split('?')[0] ?? '')

/** Replaces every address attribute a span may carry with its scrubbed form. Instrumentations set these as the span starts; this runs right after. */
function scrubSpan(span: Span, url: string | undefined): void {
  if (!url) return
  const clean = scrubUrl(url)
  if (clean === url) return
  const [path, query] = clean.split('?')
  span.setAttribute('url.path', path ?? '')
  span.setAttribute('url.query', query ?? '')
  span.setAttribute('http.target', clean)
  span.setAttribute('url.full', `${env.PUBLIC_URL}${clean}`)
}

/** The running SDK, or null when telemetry is off. */
let sdk: NodeSDK | null = null

if (env.OTEL_EXPORTER_OTLP_ENDPOINT) {
  // An empty OTEL_* setting means unset, as everywhere else in the API (see env.ts), rather than an empty value the SDK would try to use.
  for (const [key, value] of Object.entries(process.env)) if (key.startsWith('OTEL_') && value === '') delete process.env[key]
  sdk = new NodeSDK({
    serviceName: env.OTEL_SERVICE_NAME ?? (basename(process.argv[1] ?? '') === 'worker.ts' ? 'purratrix-worker' : 'purratrix-api'),
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (req) => isProbe(req.url),
        requestHook: (span, req) => scrubSpan(span, 'url' in req ? req.url : undefined),
      }),
      new FastifyOtelInstrumentation({
        registerOnInitialization: true,
        ignorePaths: (opts) => PROBES.has(opts.url),
        requestHook: (span, request) => scrubSpan(span, request.url),
      }),
      // Only the statement with its placeholders: values never reach the span.
      new PgInstrumentation({ enhancedDatabaseReporting: false, requireParentSpan: true }),
      // BullMQ polls Valkey all the time; only commands made while handling something are worth a span, and only by name.
      new IORedisInstrumentation({ requireParentSpan: true, dbStatementSerializer: (command) => command }),
      new UndiciInstrumentation({ requireParentforSpans: true }),
      // Puts trace ids in the log lines and sends the lines, already scrubbed by the logger's own serializers, with the rest.
      new PinoInstrumentation(),
      new RuntimeNodeInstrumentation(),
    ],
  })
  sdk.start()
}

/** Whether telemetry is being collected and sent. */
export const telemetryEnabled = (): boolean => sdk !== null

/** Sends what is still buffered and stops, as the process shuts down. Never throws: telemetry must not hold up or break a shutdown. */
export async function stopTelemetry(): Promise<void> {
  await sdk?.shutdown().catch(() => {})
}

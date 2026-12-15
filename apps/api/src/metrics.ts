/**
 * Purratrix's own metrics, beside the ones the instrumentations record (requests, database, runtime). They are recorded through the OpenTelemetry API,
 * which does nothing until telemetry.ts starts the SDK, so the code that counts never needs to know whether anyone is collecting.
 *
 * Attributes are a few fixed words each (an outcome, a kind), never ids, addresses or anything a person typed, so series stay few and carry nothing
 * private.
 *
 * @module
 */

import { metrics, type Counter } from '@opentelemetry/api'
import { Queue } from 'bullmq'
import { BullMQOtel } from 'bullmq-otel'
import { newRedis } from './redis.ts'

const meter = metrics.getMeter('purratrix')

/**
 * BullMQ's own telemetry, for every queue and worker: a span for adding a job and one for working on it, linked so a run's work traces back to the
 * request that queued it, and metrics on how long jobs take and how they end.
 */
export const queueTelemetry: BullMQOtel = new BullMQOtel({ tracerName: 'bullmq', meterName: 'bullmq', enableMetrics: true })

/** Reminder emails, by `outcome`: `sent`, or `failed` when the mail server refused one (it is tried again the next hour). */
export const reminderEmails: Counter = meter.createCounter('purratrix.reminders.emails', { description: 'Reminder emails handed to the mail server, or refused by it.', unit: '{email}' })

/**
 * The assistant's runs as they end, by `kind` (`draft`, `revise`, `recheck` or `agent`) and `outcome` (`ready` for review, `failed`, `cancelled`, or
 * `no_changes`).
 */
export const assistantRuns: Counter = meter.createCounter('purratrix.assistant.runs', { description: "The assistant's runs as they end.", unit: '{run}' })

/** Tokens the model read and wrote, by `direction`: `input` or `output`. What the model provider bills for. */
export const assistantTokens: Counter = meter.createCounter('purratrix.assistant.tokens', { description: 'Tokens sent to and received from the model.', unit: '{token}' })

/** Sign-ins as they finish, by `outcome`: `ok`, or the error code a person is shown (`expired`, `cancelled`, `provider`, `disabled` and so on). */
export const signIns: Counter = meter.createCounter('purratrix.auth.signins', { description: 'Sign-ins as they finish, by outcome.', unit: '{signin}' })

/** The queues whose jobs are counted, and the states counted in each. */
const QUEUES = ['assistant', 'reminders'] as const
const STATES = ['waiting', 'active', 'delayed', 'failed'] as const

/**
 * Reports how many jobs each queue holds, by `queue` and `state`, each time metrics are collected. Waiting runs piling up mean the assistant can't keep
 * up; reminder jobs failing mean the mail server is refusing. The queues are only opened when something collects, so with telemetry off this costs
 * nothing. Call once, in the process that serves requests.
 */
export function observeQueues(): void {
  let queues: Queue[] | null = null
  meter
    .createObservableGauge('purratrix.queue.jobs', { description: 'Jobs in each queue, by state.', unit: '{job}' })
    .addCallback(async (result) => {
      queues ??= QUEUES.map((name) => new Queue(name, { connection: newRedis({ maxRetriesPerRequest: null }) }))
      for (const q of queues) {
        const counts = await q.getJobCounts(...STATES).catch(() => null)
        if (counts) for (const state of STATES) result.observe(counts[state] ?? 0, { queue: q.name, state })
      }
    })
}

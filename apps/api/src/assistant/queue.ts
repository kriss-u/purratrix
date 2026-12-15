/**
 * The queue assistant runs wait in (BullMQ on Valkey), so a slow model never holds up a request and a restart doesn't lose a run.
 *
 * @module
 */

import { Queue, Worker } from 'bullmq'
import { env } from '../env.ts'
import { queueTelemetry } from '../metrics.ts'
import { newRedis } from '../redis.ts'
import { recheckDueRoadmaps } from './recheck.ts'
import { processRun } from './runs.ts'

/**
 * Runs wait in a queue in Valkey, so a slow model never holds up a request and a restart doesn't lose them. One run at a time by default: a free tier or
 * a local model answers one request at once anyway.
 */
const QUEUE = 'assistant'
let queue: Queue | null = null

/** Puts a run on the queue for a worker to pick up. */
export async function enqueueRun(runId: string): Promise<void> {
  queue ??= new Queue(QUEUE, { connection: newRedis({ maxRetriesPerRequest: null }), telemetry: queueTelemetry })
  // A run that fails is stored as failed by processRun, so the job itself is never retried (that would spend tokens twice).
  await queue.add('draft', { runId }, { jobId: runId, attempts: 1, removeOnComplete: 1000, removeOnFail: 1000 })
}

/** The id of the daily job that checks roadmaps' web pages; there is one for the whole site, however many workers run. */
const RECHECK_JOB = 'recheck-sources'

/**
 * Starts working through the queue in this process, and schedules the daily check of web pages (AI_RECHECK_CRON, or none when it is `off`). Returns a
 * function that stops it, letting the current run finish.
 */
export function startAssistantWorker(): () => Promise<void> {
  const worker = new Worker(
    QUEUE,
    async (job) => {
      if (job.name === 'recheck') {
        const found = await recheckDueRoadmaps(enqueueRun)
        if (found.size) console.log(`source re-check: ${found.size} roadmap(s) checked, ${[...found.values()].filter((o) => o.run).length} run(s) started`)
        return
      }
      await processRun(String(job.data.runId))
    },
    { connection: newRedis({ maxRetriesPerRequest: null }), telemetry: queueTelemetry, concurrency: env.AI_CONCURRENCY },
  )
  worker.on('error', (e) => console.error('assistant worker', e.message))
  queue ??= new Queue(QUEUE, { connection: newRedis({ maxRetriesPerRequest: null }), telemetry: queueTelemetry })
  const scheduled = env.AI_RECHECK_CRON === 'off' ? queue.removeJobScheduler(RECHECK_JOB) : queue.upsertJobScheduler(RECHECK_JOB, { pattern: env.AI_RECHECK_CRON, tz: 'UTC' }, { name: 'recheck', opts: { attempts: 1, removeOnComplete: 100, removeOnFail: 100 } })
  void scheduled.catch((e: Error) => console.error('could not schedule the source re-check', e.message))
  return async () => {
    await worker.close()
    await queue?.close()
  }
}

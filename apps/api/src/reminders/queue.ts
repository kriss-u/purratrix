/**
 * Schedules the reminder job: once an hour, on its own BullMQ queue, so reminders run whether or not the authoring assistant is set up. However
 * many API processes or workers start it, the job scheduler makes one job an hour and only one of them takes it.
 *
 * @module
 */

import { Queue, Worker } from 'bullmq'
import { queueTelemetry } from '../metrics.ts'
import { newRedis } from '../redis.ts'
import { runReminders } from './job.ts'
import { sendMail } from './mail.ts'

const QUEUE = 'reminders'
const JOB = 'send-reminders'

/** Starts the hourly reminder job in this process. Returns a function that stops it, letting a run in progress finish. */
export function startReminderWorker(): () => Promise<void> {
  const worker = new Worker(
    QUEUE,
    async () => {
      const run = await runReminders(sendMail)
      if (run.sent || run.failed) console.log(`reminders: ${run.sent} sent, ${run.failed} failed`)
    },
    { connection: newRedis({ maxRetriesPerRequest: null }), telemetry: queueTelemetry, concurrency: 1 },
  )
  worker.on('error', (e) => console.error('reminder worker', e.message))
  const queue = new Queue(QUEUE, { connection: newRedis({ maxRetriesPerRequest: null }), telemetry: queueTelemetry })
  // A few minutes past the hour, away from everything else that runs on the hour.
  void queue
    .upsertJobScheduler(JOB, { pattern: '7 * * * *', tz: 'UTC' }, { name: JOB, opts: { attempts: 1, removeOnComplete: 50, removeOnFail: 50 } })
    .catch((e: Error) => console.error('could not schedule reminders', e.message))
  return async () => {
    await worker.close()
    await queue.close()
  }
}

/**
 * Works through the assistant's queued runs in a process of its own, for a deployment that sets AI_WORKER=false on the API so a long run never shares
 * a process with requests.
 *
 * @module
 */

// First, so the instrumentations are in place before pg and ioredis load (see telemetry.ts).
import { stopTelemetry } from './telemetry.ts'
import { assistantEnabled } from './assistant/runs.ts'
import { startAssistantWorker } from './assistant/queue.ts'

if (!assistantEnabled()) {
  console.error('The assistant is not set up: set AI_BASE_URL and AI_MODEL.')
  process.exit(1)
}
const stop = startAssistantWorker()
console.log('assistant worker started')
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void stop().then(stopTelemetry).then(() => process.exit(0)))

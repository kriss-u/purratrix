/**
 * Measures drafting on real sources, for tuning the prompt: drafts a roadmap from local files with the configured model and prints what the draft
 * used (task types, conditions, deadlines, citations). Nothing is saved; it only reads the site's configuration.
 *
 * ```
 * pnpm --filter @purratrix/api draft:eval --roadmap <slug> handbook.pdf rules.docx
 * pnpm --filter @purratrix/api draft:eval --roadmap <slug> --compare --out draft.json handbook.pdf
 * ```
 *
 * `--compare` drafts twice, without and then with the review pass, so the two can be set side by side. `--out` writes the (last) outline as JSON.
 * Each draft spends tokens on the configured provider, and counts toward nothing else: it does not start a run, so the daily limit does not apply.
 *
 * @module
 */

import { readFile, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { parseArgs } from 'node:util'
import { eq } from 'drizzle-orm'
import { db } from './db.ts'
import { env } from './env.ts'
import { roadmap } from './tables.ts'
import { draftStats, proposeDraft, type DraftResult, type RunSource } from './assistant/draft.ts'
import { buildCatalog, currentProvider } from './assistant/runs.ts'
import { extractText } from './sources/extract.ts'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    roadmap: { type: 'string' },
    compare: { type: 'boolean', default: false },
    instruction: { type: 'string' },
    out: { type: 'string' },
  },
})
if (!values.roadmap || !positionals.length) {
  console.error('Usage: draft:eval --roadmap <slug> [--compare] [--instruction "..."] [--out draft.json] <file>...')
  process.exit(2)
}

const [r] = await db.select({ id: roadmap.id }).from(roadmap).where(eq(roadmap.slug, values.roadmap)).limit(1)
if (!r) {
  console.error(`No roadmap with the slug "${values.roadmap}".`)
  process.exit(2)
}
const { catalog } = await buildCatalog(r.id)
const sources: RunSource[] = []
for (const [i, path] of positionals.entries()) sources.push({ number: i + 1, name: basename(path), pages: await extractText(new Uint8Array(await readFile(path)), '', basename(path)) })

/** One draft, with the time it took. */
async function once(review: boolean): Promise<{ result: DraftResult; seconds: number }> {
  const started = Date.now()
  const result = await proposeDraft({
    provider: currentProvider(),
    catalog,
    sources,
    instruction: values.instruction,
    maxContextTokens: env.AI_MAX_CONTEXT_TOKENS,
    maxOutputTokens: env.AI_MAX_OUTPUT_TOKENS,
    review,
  })
  return { result, seconds: Math.round((Date.now() - started) / 1000) }
}

const runs = values.compare ? [false, true] : [env.AI_DRAFT_REVIEW]
let last: DraftResult | undefined
for (const review of runs) {
  const { result, seconds } = await once(review)
  last = result
  const s = draftStats(result.outline, result.proposals)
  console.log(`\n${review ? 'With review' : 'Without review'} (${result.review}), ${seconds}s, ${result.usage.input} tokens in, ${result.usage.output} out`)
  console.log(`  steps ${s.steps}, tasks ${s.tasks}: ${Object.entries(s.tasksByType).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`)
  console.log(`  for some people ${s.conditional}, with a deadline ${s.withDeadline} (person-dependent ${s.withDue}), citing a source ${s.cited}/${s.steps + s.tasks}`)
  console.log(`  proposed ${s.proposed}: ${[...result.proposals.attributes, ...result.proposals.periods, ...result.proposals.deadlineKinds].map((p) => p.key).join(', ') || 'nothing'}`)
  if (result.notes.length) console.log(`  left out: ${result.notes.join(' | ')}`)
  if (result.summary) console.log(`  summary: ${result.summary}`)
}
if (values.out && last) await writeFile(values.out, JSON.stringify({ outline: last.outline, proposals: last.proposals }, null, 2))
await db.$client.end()
// The run log's Valkey client may still be open; the script is done either way.
process.exit(0)

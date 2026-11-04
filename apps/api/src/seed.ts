import { and, isNull, sql } from 'drizzle-orm'
import { db, registryEntry, roadmap } from './db.js'
import { DEADLINE_TYPES } from './deadline-types.js'
import { DEGREE_LEVELS } from './degree-levels.js'
import { seedSampleRoadmap } from './seed-roadmap.js'

const NODE_TYPES = [
  { key: 'key_step', name: 'Key step', shape: 'rounded_box', fill: '#FDE047', border: '#000000', borderWidth: 3, radius: 8, text: '#000000', weight: 600, icon: null, meaning: 'Key step' },
  { key: 'mandatory', name: 'Mandatory', shape: 'rounded_box', fill: '#FCE7F3', border: '#BE185D', borderWidth: 2, radius: 6, text: '#831843', weight: 600, icon: 'asterisk', meaning: 'Mandatory, a task that has to be done under a step' },
  { key: 'optional', name: 'Optional', shape: 'dashed_box', fill: '#FEF9C3', border: '#000000', borderWidth: 2, radius: 8, text: '#000000', weight: 500, icon: 'circle-dashed', meaning: 'Optional, neither mandatory nor recommended' },
  { key: 'anytime', name: 'Do any time', shape: 'pill', fill: '#FFFFFF', border: '#000000', borderWidth: 2, radius: 999, text: '#000000', weight: 500, icon: 'clock', meaning: 'Do any time' },
  { key: 'recommended', name: 'Recommended', shape: 'rounded_box', fill: '#DCFCE7', border: '#15803D', borderWidth: 2, radius: 8, text: '#14532D', weight: 600, icon: 'star', meaning: 'Recommended, highly advised but not mandatory' },
  { key: 'alternative', name: 'Alternative', shape: 'rounded_box', fill: '#F3E8FF', border: '#7E22CE', borderWidth: 2, radius: 8, text: '#3B0764', weight: 500, icon: 'arrow-left-right', meaning: 'Alternative, can be chosen instead of another' },
  { key: 'condition', name: 'Condition', shape: 'pill', fill: '#FFFFFF', border: '#000000', borderWidth: 1, radius: 999, text: '#000000', weight: 500, icon: 'circle-help', meaning: 'Condition, when the step applies' },
  { key: 'deadline', name: 'Deadline', shape: 'chip', fill: '#DC2626', border: '#DC2626', borderWidth: 1, radius: 6, text: '#FFFFFF', weight: 600, icon: 'diamond', meaning: 'Deadline' },
  { key: 'callout', name: 'Callout', shape: 'rounded_box', fill: '#E0F2FE', border: '#0369A1', borderWidth: 1, radius: 8, text: '#0C4A6E', weight: 400, icon: 'info', meaning: 'Note on a step' },
  { key: 'milestone', name: 'Milestone', shape: 'rounded_box', fill: '#000000', border: '#000000', borderWidth: 1, radius: 16, text: '#FFFFFF', weight: 600, icon: 'flag', meaning: 'Goal at the end of the route' },
  { key: 'group_box', name: 'Group', shape: 'group', fill: '#FFFFFF', border: '#A1A1AA', borderWidth: 1.5, radius: 10, text: '#000000', weight: 400, icon: null, meaning: 'Group of tasks under a step' },
  { key: 'subroadmap_group', name: 'Shared block', shape: 'container', fill: 'transparent', border: '#0F766E', borderWidth: 2, radius: 12, text: '#0F766E', weight: 500, icon: null, meaning: 'Shared steps used by more than one roadmap' },
]

const CONNECTORS = [
  { key: 'route', name: 'Route', color: '#2563EB', width: 4, dash: null, meaning: 'The main path' },
  { key: 'dotted', name: 'Dotted', color: '#18181B', width: 2, dash: '2 6', meaning: 'Joins the tasks under a step to that step' },
  { key: 'lead', name: 'Start / end line', color: '#2563EB', width: 3, dash: '8 7', meaning: 'Where the route starts and ends' },
  { key: 'stage_divider', name: 'Stage divider', color: '#000000', width: 3, dash: null, meaning: 'A new stage starts here' },
]

const STATUSES = [
  { key: 'done', name: 'Done', icon: 'check-circle' },
  { key: 'in_progress', name: 'In progress', icon: 'circle-dot' },
  { key: 'skipped', name: 'Skipped', icon: 'minus-circle' },
]

/**
 * Inserts or updates the default registry entries so the editor and legend have something to render.
 */
async function seedRegistry(): Promise<void> {
  const rows = [
    ...NODE_TYPES.map((spec) => ({ kind: 'node', key: spec.key, spec })),
    ...CONNECTORS.map((spec) => ({ kind: 'connector', key: spec.key, spec })),
    ...STATUSES.map((spec) => ({ kind: 'status', key: spec.key, spec })),
    ...DEGREE_LEVELS.map((spec) => ({ kind: 'degree_level', key: spec.key, spec })),
    ...DEADLINE_TYPES.map((spec) => ({ kind: 'deadline_type', key: spec.key, spec })),
  ]
  for (const row of rows) {
    // Deadline rules and degree levels are edited in the admin, so seeding only adds the ones that are missing and never overwrites an edit.
    const insert = db.insert(registryEntry).values(row)
    if (row.kind === 'deadline_type' || row.kind === 'degree_level') await insert.onConflictDoNothing()
    else await insert.onConflictDoUpdate({ target: [registryEntry.kind, registryEntry.key], set: { spec: row.spec } })
  }
}

/**
 * Gives roadmaps that have no degree level the one whose name matches their degree text (ignoring case), so older roadmaps pick up default deadlines.
 * Roadmaps whose text matches no level are left alone; an editor sets their level in the editor's Term dialog.
 */
async function backfillDegreeLevels(): Promise<void> {
  for (const level of DEGREE_LEVELS) {
    await db
      .update(roadmap)
      .set({ degreeLevel: level.key })
      .where(and(isNull(roadmap.degreeLevel), sql`lower(${roadmap.degree}) = lower(${level.name})`))
  }
}

await seedRegistry()
await backfillDegreeLevels()
await seedSampleRoadmap()
await db.$client.end()

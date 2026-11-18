import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { db, registryEntry, roadmap } from './db.js'
import { DEADLINE_TYPES } from './deadline-types.js'
import { DEGREE_LEVELS } from './degree-levels.js'

// `name` and `meaning` are what readers see in the legend, so they say what the reader does, not how the step is drawn. Editors can change them in Admin › Node types.
const NODE_TYPES = [
  { key: 'key_step', name: 'Main step', shape: 'rounded_box', fill: '#FDE047', border: '#000000', borderWidth: 2, radius: 8, text: '#000000', weight: 600, icon: null, group: 'main_route', order: 0, meaning: 'A step on the main route. Follow them in order, from start to finish.' },
  { key: 'mandatory', name: 'Required', shape: 'rounded_box', fill: '#FCE7F3', border: '#BE185D', borderWidth: 2, radius: 6, text: '#831843', weight: 600, icon: 'asterisk', group: 'tasks', order: 0, meaning: 'A task you must finish to complete the step it hangs off.' },
  { key: 'recommended', name: 'Recommended', shape: 'rounded_box', fill: '#DCFCE7', border: '#15803D', borderWidth: 2, radius: 8, text: '#14532D', weight: 600, icon: 'star', group: 'tasks', order: 1, meaning: 'A task we strongly advise, though you can go on without it.' },
  { key: 'optional', name: 'Optional', shape: 'dashed_box', fill: '#FEF9C3', border: '#000000', borderWidth: 2, radius: 8, text: '#000000', weight: 500, icon: 'circle-dashed', group: 'tasks', order: 2, meaning: 'A task you can do if it helps you. Nothing depends on it.' },
  { key: 'anytime', name: 'Any time', shape: 'pill', fill: '#FFFFFF', border: '#000000', borderWidth: 2, radius: 999, text: '#000000', weight: 500, icon: 'clock', group: 'tasks', order: 3, meaning: 'A task you can do whenever suits you. It is not tied to one point on the route.' },
  { key: 'alternative', name: 'Alternative (pick one)', shape: 'rounded_box', fill: '#F3E8FF', border: '#7E22CE', borderWidth: 2, radius: 8, text: '#3B0764', weight: 500, icon: 'arrow-left-right', group: 'tasks', order: 4, meaning: 'One of several options. Choose the one that fits you; you do not need the others.' },
  { key: 'callout', name: 'Note', shape: 'rounded_box', fill: '#E0F2FE', border: '#0369A1', borderWidth: 1, radius: 8, text: '#0C4A6E', weight: 400, icon: 'info', group: 'notes', order: 0, meaning: 'Extra information or a tip about the step it points to.' },
  { key: 'milestone', name: 'Goal', shape: 'rounded_box', fill: '#000000', border: '#000000', borderWidth: 1, radius: 16, text: '#FFFFFF', weight: 600, icon: 'flag', group: 'notes', order: 1, meaning: 'Where the route ends: what you have achieved when you get here.' },
  { key: 'group_box', name: 'Task group', shape: 'group', fill: '#FFFFFF', border: '#A1A1AA', borderWidth: 1.5, radius: 10, text: '#000000', weight: 400, icon: null, group: 'grouping', order: 0, meaning: 'A box holding the tasks that belong to one step.' },
  { key: 'subroadmap_group', name: 'Shared block', shape: 'container', fill: 'transparent', border: '#0F766E', borderWidth: 2, radius: 12, text: '#0F766E', weight: 500, icon: null, group: 'grouping', order: 1, meaning: 'Steps shared by several roadmaps. They read the same wherever they appear.' },
]

/** Node types that are no longer types: see the end of `seedRegistry`. */
const RETIRED_NODE_TYPES = ['condition', 'deadline']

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
    // Node types are edited in the admin too, but a type nobody has edited yet still takes the seed's latest defaults (new names, descriptions, groups).
    else if (row.kind === 'node') await insert.onConflictDoUpdate({ target: [registryEntry.kind, registryEntry.key], set: { spec: row.spec }, setWhere: sql`${registryEntry.spec}->>'editedAt' is null` })
    else await insert.onConflictDoUpdate({ target: [registryEntry.kind, registryEntry.key], set: { spec: row.spec } })
  }
  // Condition and deadline used to be node types, but no step is ever of those types: they are fields on a step, drawn as the band at its bottom.
  // Their old rows are archived rather than deleted, so nothing that still names them breaks.
  await db.update(registryEntry).set({ state: 'archived' }).where(and(eq(registryEntry.kind, 'node'), inArray(registryEntry.key, RETIRED_NODE_TYPES)))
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
await db.$client.end()

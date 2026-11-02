import { db, registryEntry } from './db.js'
import { seedSampleRoadmap } from './seed-roadmap.js'

const NODE_TYPES = [
  { key: 'key_step', name: 'Key step', shape: 'rounded_box', fill: '#FDE047', border: '#000000', borderWidth: 3, radius: 8, text: '#000000', weight: 600, icon: null, meaning: 'Key step' },
  { key: 'sub_step', name: 'Sub step', shape: 'rounded_box', fill: '#18181B', border: '#18181B', borderWidth: 1, radius: 6, text: '#FFFFFF', weight: 500, icon: null, meaning: 'Sub step or checkpoint' },
  { key: 'optional', name: 'Optional', shape: 'dashed_box', fill: '#FEF9C3', border: '#000000', borderWidth: 2, radius: 8, text: '#000000', weight: 500, icon: 'circle-dashed', meaning: 'Optional, only some applicants' },
  { key: 'anytime', name: 'Do any time', shape: 'pill', fill: '#FFFFFF', border: '#000000', borderWidth: 2, radius: 999, text: '#000000', weight: 500, icon: 'clock', meaning: 'Do any time' },
  { key: 'recommended', name: 'Recommended', shape: 'rounded_box', fill: '#DCFCE7', border: '#15803D', borderWidth: 2, radius: 8, text: '#14532D', weight: 600, icon: 'star', meaning: 'Recommended' },
  { key: 'alternative', name: 'Alternative', shape: 'rounded_box', fill: '#F3E8FF', border: '#7E22CE', borderWidth: 2, radius: 8, text: '#3B0764', weight: 500, icon: 'arrow-left-right', meaning: 'Alternative, pick one' },
  { key: 'condition', name: 'Condition', shape: 'pill', fill: '#FFFFFF', border: '#000000', borderWidth: 1, radius: 999, text: '#000000', weight: 500, icon: 'circle-help', meaning: 'Condition, when the step applies' },
  { key: 'deadline', name: 'Deadline', shape: 'chip', fill: '#000000', border: '#000000', borderWidth: 1, radius: 6, text: '#FFFFFF', weight: 600, icon: 'diamond', meaning: 'Deadline' },
  { key: 'callout', name: 'Callout', shape: 'rounded_box', fill: '#E0F2FE', border: '#0369A1', borderWidth: 1, radius: 8, text: '#0C4A6E', weight: 400, icon: 'info', meaning: 'Note on a step' },
  { key: 'start', name: 'Start', shape: 'pill', fill: '#16A34A', border: '#14532D', borderWidth: 2, radius: 999, text: '#FFFFFF', weight: 600, icon: 'play', meaning: 'Start here' },
  { key: 'end', name: 'End', shape: 'pill', fill: '#000000', border: '#000000', borderWidth: 2, radius: 999, text: '#FFFFFF', weight: 600, icon: 'stop', meaning: 'End of the roadmap' },
  { key: 'milestone', name: 'Milestone', shape: 'rounded_box', fill: '#000000', border: '#000000', borderWidth: 1, radius: 16, text: '#FFFFFF', weight: 600, icon: 'flag', meaning: 'Goal at the end of the route' },
  { key: 'group_box', name: 'Group', shape: 'group', fill: '#FFFFFF', border: '#A1A1AA', borderWidth: 1.5, radius: 10, text: '#000000', weight: 400, icon: null, meaning: 'Group of sub steps' },
  { key: 'subroadmap_group', name: 'Sub-roadmap group', shape: 'container', fill: 'transparent', border: '#0F766E', borderWidth: 2, radius: 12, text: '#0F766E', weight: 500, icon: null, meaning: 'Shared steps from another roadmap' },
]

const CONNECTORS = [
  { key: 'route', name: 'Route', color: '#2563EB', width: 4, dash: null, meaning: 'The main path' },
  { key: 'dotted', name: 'Dotted', color: '#18181B', width: 2, dash: '2 6', meaning: 'Joins sub steps to a key step' },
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
  ]
  for (const row of rows) {
    await db
      .insert(registryEntry)
      .values(row)
      .onConflictDoUpdate({ target: [registryEntry.kind, registryEntry.key], set: { spec: row.spec } })
  }
}

await seedRegistry()
await seedSampleRoadmap()
await db.$client.end()

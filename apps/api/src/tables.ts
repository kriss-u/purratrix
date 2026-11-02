import { integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'

export const registryEntry = pgTable(
  'registry_entry',
  {
    kind: text('kind').notNull(),
    key: text('key').notNull(),
    spec: jsonb('spec').notNull(),
    state: text('state').notNull().default('active'),
  },
  (t) => [primaryKey({ columns: [t.kind, t.key] })],
)

export const roadmap = pgTable('roadmap', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique('roadmap_slug_key'),
  title: text('title').notNull(),
  program: text('program').notNull(),
  degree: text('degree').notNull(),
  context: jsonb('context').notNull().default({}),
  publishedVersionId: uuid('published_version_id'),
  createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
})

export const roadmapVersion = pgTable(
  'roadmap_version',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    number: integer('number').notNull(),
    state: text('state').notNull(),
    rev: integer('rev').notNull().default(0),
    doc: jsonb('doc').notNull(),
    label: text('label'),
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [unique('roadmap_version_roadmap_id_number_key').on(t.roadmapId, t.number)],
)

export const roadmapPublished = pgTable('roadmap_published', {
  roadmapId: uuid('roadmap_id')
    .primaryKey()
    .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  versionId: uuid('version_id').notNull(),
  compileRev: integer('compile_rev').notNull(),
  graph: jsonb('graph').notNull(),
  compiledAt: timestamp('compiled_at', { precision: 3 }).notNull().defaultNow(),
})

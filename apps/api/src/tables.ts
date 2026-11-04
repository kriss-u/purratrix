import { boolean, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'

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

/**
 * A program (Computer Science, Biology, ...). Roadmaps point at one, so a name is typed once and spelled the same everywhere.
 */
export const program = pgTable('program', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique('program_slug_key'),
  name: text('name').notNull().unique('program_name_key'),
  state: text('state').notNull().default('active'),
  createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
})

export const roadmap = pgTable('roadmap', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique('roadmap_slug_key'),
  title: text('title').notNull(),
  programId: uuid('program_id')
    .notNull()
    .references(() => program.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
  degree: text('degree').notNull(),
  context: jsonb('context').notNull().default({}),
  /** The degree level (a registry key such as masters). It decides which default deadline rules the roadmap's term uses. */
  degreeLevel: text('degree_level'),
  /** The term the roadmap is for, such as { season: 'fall', year: 2027 }. Empty until one is chosen. */
  term: jsonb('term'),
  /** The date of each kind of deadline for the term, by deadline type. They start as the defaults for the term and can be edited. */
  termDates: jsonb('term_dates').notNull().default({}),
  /** When true the term, degree level and deadline dates cannot be changed. Publishing locks them, and an editor can unlock them. */
  deadlinesLocked: boolean('deadlines_locked').notNull().default(false),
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

/**
 * A shared block: a small graph (a sub-roadmap or a single step) that many roadmaps place and follow. Its content lives in `block_version`.
 */
export const block = pgTable('block', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique('block_slug_key'),
  title: text('title').notNull(),
  state: text('state').notNull().default('active'),
  createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
})

export const blockVersion = pgTable(
  'block_version',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    blockId: uuid('block_id')
      .notNull()
      .references(() => block.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    number: integer('number').notNull(),
    /** draft, published or archived. Roadmaps always follow the newest published version. */
    state: text('state').notNull(),
    rev: integer('rev').notNull().default(0),
    doc: jsonb('doc').notNull(),
    /** The step the route enters the block at, and the step it leaves from. Both are ids in `doc`. */
    entryNodeId: text('entry_node_id').notNull(),
    exitNodeId: text('exit_node_id').notNull(),
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [unique('block_version_block_id_number_key').on(t.blockId, t.number)],
)

/**
 * A bucket: a document of reusable items (steps, groups, routed notes) that roadmaps link to, like a component library on one page. Its layout does not matter.
 * Roadmaps follow the newest published version of the bucket. Its content lives in `bucket_version`.
 */
export const bucket = pgTable('bucket', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique('bucket_slug_key'),
  title: text('title').notNull(),
  state: text('state').notNull().default('active'),
  createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
})

export const bucketVersion = pgTable(
  'bucket_version',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bucketId: uuid('bucket_id')
      .notNull()
      .references(() => bucket.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    number: integer('number').notNull(),
    /** draft, published or archived. Roadmaps always follow the newest published version. */
    state: text('state').notNull(),
    rev: integer('rev').notNull().default(0),
    /** A roadmap document that also lists the importable `items`. */
    doc: jsonb('doc').notNull(),
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [unique('bucket_version_bucket_id_number_key').on(t.bucketId, t.number)],
)

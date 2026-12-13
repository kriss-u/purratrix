import { sql } from 'drizzle-orm'
import { boolean, check, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

export const registryEntry = pgTable(
  'registry_entry',
  {
    kind: text('kind').notNull(),
    key: text('key').notNull(),
    spec: jsonb('spec').notNull(),
    state: text('state').notNull().default('active'),
    /**
     * The key that picks this node type or connector from the keyboard: one capital letter or digit, pressed after a leader key (T for a node type, L for a line).
     * Empty when it has none. Only node types and connectors have one, no two of a kind share one, and the check keeps anything else out, so readers and writers
     * can rely on the shape without checking it again.
     */
    keyboardShortcut: text('keyboard_shortcut'),
  },
  (t) => [
    primaryKey({ columns: [t.kind, t.key] }),
    check('registry_entry_shortcut_check', sql`${t.keyboardShortcut} is null or (${t.kind} in ('node', 'connector') and ${t.keyboardShortcut} ~ '^[A-Z0-9]$')`),
    uniqueIndex('registry_entry_shortcut_key').on(t.kind, t.keyboardShortcut).where(sql`${t.keyboardShortcut} is not null`),
  ],
)

/**
 * A program (Computer Science, Biology, ...). Roadmaps point at one, so a name is typed once and spelled the same everywhere.
 */
export const program = pgTable('program', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique('program_slug_key'),
  name: text('name').notNull().unique('program_name_key'),
  /** A short form of the name, such as CSE for Computer Science and Engineering. Empty until an editor sets one; unique when set. */
  abbreviation: text('abbreviation').unique('program_abbreviation_key'),
  /** The college that offers it (Engineering, Science, ...), for grouping on the home page. Empty until an editor sets one. */
  college: text('college'),
  /**
   * Whether the home page announces this program as coming soon while it has no published roadmap. Off keeps a program being set up out of sight.
   * A published roadmap makes the program "available" whatever this says.
   */
  comingSoon: boolean('coming_soon').notNull().default(false),
  state: text('state').notNull().default('active'),
  createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
})

/**
 * A degree level an editor has announced as coming soon for a program (CSE Master's, say). The level is coming soon only until a roadmap of that level is
 * published for the program; after that the row is ignored, so nobody has to remember to switch it off.
 */
export const programComingSoonLevel = pgTable(
  'program_coming_soon_level',
  {
    programId: uuid('program_id')
      .notNull()
      .references(() => program.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** A degree level key from the registry, such as masters. */
    degreeLevel: text('degree_level').notNull(),
  },
  (t) => [primaryKey({ columns: [t.programId, t.degreeLevel] })],
)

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

/**
 * Everyone who has signed in. Identity lives with the OpenID Connect provider; this row holds what Purratrix itself knows about the person.
 * `answers` holds what they have said about themselves, one value per facet, asked for only when a roadmap needs it.
 */
export const appUser = pgTable('app_user', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** The provider's issuer and subject, `<iss>|<sub>`: the stable key for a person. Null only for accounts made before single sign-on. */
  subject: text('subject').unique('app_user_subject_key'),
  /** Always stored lower case and trimmed. Copied from the provider at each sign-in; never used to authenticate. */
  email: text('email').notNull().unique('app_user_email_key'),
  /** Left from local password accounts made before single sign-on. Never read. */
  passwordHash: text('password_hash'),
  /** What the person asked to be called. Shown in the header and on the profile. */
  name: text('name').notNull().default(''),
  /** Roles granted in Purratrix by an admin. */
  roles: text('roles').array().notNull().default(sql`'{}'::text[]`),
  /** Roles the identity provider asserted at the last sign-in (see OIDC_ROLES_CLAIM). Replaced at every sign-in, never edited here. */
  providerRoles: text('provider_roles').array().notNull().default(sql`'{}'::text[]`),
  answers: jsonb('answers').notNull().default({}),
  /** A disabled account cannot sign in and its sessions end at once. */
  disabled: boolean('disabled').notNull().default(false),
  lastSignInAt: timestamp('last_sign_in_at', { precision: 3 }),
  createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
})

/**
 * A student's own copy of a roadmap: the roadmaps they chose to personalize or started tracking. It is made when they press "Personalize this roadmap"
 * and also when they first change something on one (their hide setting, later a step's status), so they never have to ask for it twice.
 * What a student has said about themselves stays on `app_user.answers`, shared by every roadmap; only choices about this one roadmap live here.
 */
export const userRoadmap = pgTable(
  'user_roadmap',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => appUser.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** Whether steps that do not apply are left out of the map (true) or only faded (false). */
    hideInapplicable: boolean('hide_inapplicable').notNull().default(false),
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.roadmapId] })],
)

/**
 * What a student has marked a step as: in progress, done or skipped. A step with no row is "not started". It is kept by roadmap and step id, not by version,
 * so publishing a newer version never loses anyone's marks; a mark for a step that has since been removed is simply ignored when reading.
 */
export const stepProgress = pgTable(
  'step_progress',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => appUser.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    nodeId: text('node_id').notNull(),
    status: text('status').notNull(),
    updatedAt: timestamp('updated_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.roadmapId, t.nodeId] }),
    check('step_progress_status_check', sql`${t.status} in ('in_progress', 'done', 'skipped')`),
  ],
)

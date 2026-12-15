/**
 * Every table, as Drizzle declares it. Migrations in `apps/api/drizzle` are generated from this file.
 *
 * @module
 */

import { sql } from 'drizzle-orm'
import { boolean, check, date, doublePrecision, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

/**
 * The node and connector types: how each kind of step and line is drawn, what it means to readers, and its key. Admins edit them under Node types.
 */
export const registryEntry = pgTable(
  'registry_entry',
  {
    /** `node` for a node type, `connector` for a connector type. */
    kind: text('kind').notNull(),
    /** The type's key, which documents store. Never changes once made. */
    key: text('key').notNull(),
    /** How it is drawn (graph-core's `NodeSpec` or `ConnectorSpec`). */
    spec: jsonb('spec').notNull(),
    /** `active`, or `archived` to keep it out of the editor's palette while documents that use it still draw. */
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
 * A place in the tree readers browse: a school, a department, a program, a degree level, a track. Any organisation names its own levels, so the
 * table does not know what each level means. The tree is at most four deep and has no loops; a trigger (migration 0021) enforces both, and the API
 * checks first to give a clear message (categoryTree.ts).
 */
/** A period a term can be in, such as Fall, Q1 or Cohort A, in the order admins list them. The key is fixed once made. */
export const period = pgTable(
  'period',
  {
    /** The period's key, which terms store. */
    key: text('key').primaryKey(),
    /** Its name, such as Fall. */
    name: text('name').notNull(),
    /** What it is for, in plain text, for editors and the assistant (see description.ts). */
    description: text('description'),
    /** Order in the admin's list. */
    position: integer('position').notNull().default(0),
    /** `active`, or `archived` to keep it from new terms while terms that use it keep working. */
    state: text('state').notNull().default('active'),
  },
  (t) => [
    check('period_description_check', sql`length(${t.description}) <= 500`),
    check('period_key_check', sql`${t.key} ~ '^[a-z][a-z0-9_]{0,31}$'`),
    check('period_name_check', sql`length(${t.name}) between 1 and 60`),
    check('period_state_check', sql`${t.state} in ('active', 'archived')`),
  ],
)

/** A kind of deadline (priority, regular...). Steps name it by key; when it falls is up to each schedule. */
export const deadlineType = pgTable(
  'deadline_type',
  {
    /** The kind's key, which steps store in `content.deadline.type`. */
    key: text('key').primaryKey(),
    /** Its name, such as Priority deadline. */
    name: text('name').notNull(),
    /** What it is for, in plain text, for editors and the assistant (see description.ts). */
    description: text('description'),
    /** Order in the admin's list. */
    position: integer('position').notNull().default(0),
    /** `active`, or `archived` to keep it from new steps while steps that use it keep their dates. */
    state: text('state').notNull().default('active'),
  },
  (t) => [
    check('deadline_type_description_check', sql`length(${t.description}) <= 500`),
    check('deadline_type_key_check', sql`${t.key} ~ '^[a-z][a-z0-9_]{0,31}$'`),
    check('deadline_type_name_check', sql`length(${t.name}) between 1 and 60`),
    check('deadline_type_state_check', sql`${t.state} in ('active', 'archived')`),
  ],
)

/**
 * A named set of deadline rules, such as "Undergraduate admissions". A category can set one for everything under it, and a roadmap can override it;
 * a roadmap's default deadline dates come from the nearest one.
 */
export const schedule = pgTable(
  'schedule',
  {
    /** The schedule's id. */
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    /** Its name, such as Graduate admissions. */
    name: text('name').notNull(),
    /** What it is for, in plain text, for editors and the assistant (see description.ts). */
    description: text('description'),
    /** When it was made. */
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('schedule_name_key').on(sql`lower(${t.name})`),
    check('schedule_name_check', sql`length(${t.name}) between 1 and 80`),
    check('schedule_description_check', sql`length(${t.description}) <= 500`),
  ],
)

/** When one kind of deadline falls in one period under a schedule: a month and day, and the year relative to the term's year. */
export const deadlineRule = pgTable(
  'deadline_rule',
  {
    /** The schedule the rule belongs to. */
    scheduleId: uuid('schedule_id')
      .notNull()
      .references(() => schedule.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The kind of deadline it dates. */
    deadlineTypeKey: text('deadline_type_key')
      .notNull()
      .references(() => deadlineType.key, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The period it dates it in. */
    periodKey: text('period_key')
      .notNull()
      .references(() => period.key, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The month, 1 to 12. */
    month: integer('month').notNull(),
    /** The day of the month, 1 to 31; a day past the month's end falls on its last day. */
    day: integer('day').notNull(),
    /** Years from the term's year, -2 to 1: the Fall 2027 priority deadline in December 2026 is -1. */
    yearOffset: integer('year_offset').notNull().default(0),
  },
  (t) => [
    primaryKey({ name: 'deadline_rule_pkey', columns: [t.scheduleId, t.deadlineTypeKey, t.periodKey] }),
    check('deadline_rule_month_check', sql`${t.month} between 1 and 12`),
    check('deadline_rule_day_check', sql`${t.day} between 1 and 31`),
    check('deadline_rule_year_offset_check', sql`${t.yearOffset} between -2 and 1`),
  ],
)

/** The category tree, up to four levels deep: where roadmaps are listed, and what the home page's cards and filters are made of. */
export const category = pgTable(
  'category',
  {
    /** The category's id. */
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    /** The category above it; empty at the top of the tree. */
    parentId: uuid('parent_id'),
    /** Its name, unique among its siblings ignoring case. */
    name: text('name').notNull(),
    /** A short form of the name, such as CSE for Computer Science and Engineering. */
    abbreviation: text('abbreviation'),
    /** What it is for, in plain text, for editors and the assistant (see description.ts). */
    description: text('description'),
    /** Order among its siblings. */
    position: integer('position').notNull().default(0),
    /**
     * Whether the home page announces this category as coming soon while nothing is published in it. Off keeps a category being set up out of sight;
     * a published roadmap makes it available whatever this says, so nobody has to remember to switch it off.
     */
    comingSoon: boolean('coming_soon').notNull().default(false),
    /** The schedule for everything under this category that does not set its own. Empty takes the parent's. A schedule in use cannot be deleted. */
    scheduleId: uuid('schedule_id').references(() => schedule.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    /** `active` or `archived`. */
    state: text('state').notNull().default('active'),
    /** When it was made. */
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({ name: 'category_parent_id_fk', columns: [t.parentId], foreignColumns: [t.id] }).onDelete('cascade').onUpdate('cascade'),
    // Sibling names are unique ignoring case; the top of the tree counts as one parent. Abbreviations may repeat (BS for several bachelor's levels).
    uniqueIndex('category_sibling_name_key').on(sql`coalesce(${t.parentId}, '00000000-0000-0000-0000-000000000000'::uuid)`, sql`lower(${t.name})`),
    check('category_name_check', sql`length(${t.name}) between 1 and 80`),
    check('category_abbreviation_check', sql`length(${t.abbreviation}) between 1 and 12`),
    check('category_description_check', sql`length(${t.description}) <= 500`),
    check('category_state_check', sql`${t.state} in ('active', 'archived')`),
    check('category_parent_check', sql`${t.parentId} is distinct from ${t.id}`),
  ],
)

/** A roadmap: where it is listed, its term and schedule, who can open it, and which version is published. Its documents are in `roadmap_version`. */
export const roadmap = pgTable('roadmap', {
  /** The roadmap's id. */
  id: uuid('id').primaryKey().default(sql`uuidv7()`),
  /** The last part of its web address, `/roadmaps/<slug>`. */
  slug: text('slug').notNull().unique('roadmap_slug_key'),
  /** Its title. */
  title: text('title').notNull(),
  /** Where the roadmap is listed. A category that holds roadmaps cannot be deleted. */
  categoryId: uuid('category_id')
    .notNull()
    .references(() => category.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
  /** Unused; always `{}`. Kept from before roadmaps had terms and categories, so old rows still read. */
  context: jsonb('context').notNull().default({}),
  /** A schedule for this roadmap alone, in place of the one its category passes down. Empty follows the category. */
  scheduleId: uuid('schedule_id').references(() => schedule.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
  /** The term the roadmap is for: a period and a year, such as Fall 2027. Both empty until one is chosen. */
  periodKey: text('period_key').references(() => period.key, { onDelete: 'restrict', onUpdate: 'cascade' }),
  /** The year of its term; empty exactly when `period_key` is. */
  termYear: integer('term_year'),
  /** When true the term, schedule and deadline dates cannot be changed. Publishing locks them, and an editor can unlock them. */
  deadlinesLocked: boolean('deadlines_locked').notNull().default(false),
  /** The version readers see; empty while nothing is published. */
  publishedVersionId: uuid('published_version_id'),
  /**
   * Who can open the published roadmap: everyone (guests too), anyone signed in, or only people whose attributes match `accessCondition`. The API
   * enforces it everywhere a roadmap is read (see access.ts).
   */
  access: text('access').notNull().default('public'),
  /** For `cohorts`: clauses on admin- or sign-in-set attributes, by attribute and option key (never ids), that must all hold. */
  accessCondition: jsonb('access_condition').notNull().default([]),
  /**
   * When its web-page sources are fetched again to see whether they changed: every `sourceRecheckDays` days (`every`), or once that many days before
   * the term's first deadline (`before_deadline`). Empty for never. A change starts a re-check run, whose proposal waits for an editor.
   */
  sourceRecheck: text('source_recheck'),
  /** The days for `sourceRecheck`. */
  sourceRecheckDays: integer('source_recheck_days'),
  /** When its web-page sources were last fetched and compared; empty if never. */
  sourcesCheckedAt: timestamp('sources_checked_at', { precision: 3 }),
  /** When it was made. */
  createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
}, (t) => [
  check('roadmap_access_check', sql`${t.access} in ('public', 'signedIn', 'cohorts')`),
  check('roadmap_source_recheck_check', sql`(${t.sourceRecheck} is null and ${t.sourceRecheckDays} is null) or (${t.sourceRecheck} in ('every', 'before_deadline') and ${t.sourceRecheckDays} between 1 and 365)`),
  check('roadmap_term_check', sql`(${t.periodKey} is null) = (${t.termYear} is null) and (${t.termYear} is null or ${t.termYear} between 2000 and 2200)`),
])

/** The date of each kind of deadline for a roadmap's term. They start as the schedule's dates and can be edited one by one. */
export const roadmapDeadline = pgTable(
  'roadmap_deadline',
  {
    /** The roadmap the date is for. */
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The kind of deadline it dates. */
    deadlineTypeKey: text('deadline_type_key')
      .notNull()
      .references(() => deadlineType.key, { onDelete: 'restrict', onUpdate: 'cascade' }),
    /** The date, overriding what the schedule says for the roadmap's term. */
    date: date('date', { mode: 'string' }).notNull(),
  },
  (t) => [primaryKey({ name: 'roadmap_deadline_pkey', columns: [t.roadmapId, t.deadlineTypeKey] })],
)

/** The versions of a roadmap's document: at most one draft, the published one, and the ones published before it. */
export const roadmapVersion = pgTable(
  'roadmap_version',
  {
    /** The version's id. */
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    /** The roadmap it is a version of. */
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** 1 for the first version, counting up. */
    number: integer('number').notNull(),
    /** `draft`, `published` or `archived` (published before, since replaced). */
    state: text('state').notNull(),
    /** Counts the draft's saves: a save names the rev it was read at and is refused if another came in between. */
    rev: integer('rev').notNull().default(0),
    /** The document (graph-core's `RoadmapDoc`), without bucket ids, which are in `roadmap_version_link`. */
    doc: jsonb('doc').notNull(),
    /** An optional name for the version. Nothing sets it yet. */
    label: text('label'),
    /** When it was made. */
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [unique('roadmap_version_roadmap_id_number_key').on(t.roadmapId, t.number)],
)

/** The published version of each roadmap, compiled once at publish time, so reading a roadmap is a single row. */
export const roadmapPublished = pgTable('roadmap_published', {
  /** The roadmap. */
  roadmapId: uuid('roadmap_id')
    .primaryKey()
    .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  /** The version it was compiled from. */
  versionId: uuid('version_id').notNull(),
  /** How many times it has been compiled: it is compiled again when the roadmap's dates or a bucket it links to change. */
  compileRev: integer('compile_rev').notNull(),
  /** The compiled graph (graph-core's `CompiledGraph`), with bucket links read in. */
  graph: jsonb('graph').notNull(),
  /** When it was compiled. */
  compiledAt: timestamp('compiled_at', { precision: 3 }).notNull().defaultNow(),
})

/**
 * A bucket: a document of reusable items (steps, groups, routed notes) that roadmaps link to, like a component library on one page. Its layout does not matter.
 * Roadmaps follow the newest published version of the bucket. Its content lives in `bucket_version`.
 */
export const bucket = pgTable('bucket', {
  /** The bucket's id. */
  id: uuid('id').primaryKey().default(sql`uuidv7()`),
  /** The last part of its address in the admin. */
  slug: text('slug').notNull().unique('bucket_slug_key'),
  /** Its title. */
  title: text('title').notNull(),
  /** `active` or `archived`. */
  state: text('state').notNull().default('active'),
  /** When it was made. */
  createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
})

/** The versions of a bucket's document, as `roadmap_version` is for roadmaps. */
export const bucketVersion = pgTable(
  'bucket_version',
  {
    /** The version's id. */
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    /** The bucket it is a version of. */
    bucketId: uuid('bucket_id')
      .notNull()
      .references(() => bucket.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** 1 for the first version, counting up. */
    number: integer('number').notNull(),
    /** draft, published or archived. Roadmaps always follow the newest published version. */
    state: text('state').notNull(),
    /** Counts the draft's saves, as for roadmaps. */
    rev: integer('rev').notNull().default(0),
    /** A roadmap document that also lists the importable `items`. */
    doc: jsonb('doc').notNull(),
    /** When it was made. */
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [unique('bucket_version_bucket_id_number_key').on(t.bucketId, t.number)],
)

/**
 * The bucket links in a roadmap version's document: which bucket each linked step (`node`) or connector (`edge`) comes from. The document keeps the
 * rest of the link (the master's id and the anchor) but not the bucket id, so no database id is stored in JSON, the database refuses to delete a bucket
 * that anything links to, and "which roadmaps use this bucket" is a join. Links are merged back into the document whenever it is read.
 */
export const roadmapVersionLink = pgTable(
  'roadmap_version_link',
  {
    /** The roadmap version whose document has the link. */
    versionId: uuid('version_id')
      .notNull()
      .references(() => roadmapVersion.id, { onDelete: 'cascade' }),
    /** `node` for a linked step, `edge` for a linked connector. */
    elementKind: text('element_kind').notNull(),
    /** The step's or connector's id in the document. */
    elementId: text('element_id').notNull(),
    /** The bucket it is linked to. */
    bucketId: uuid('bucket_id')
      .notNull()
      .references(() => bucket.id, { onDelete: 'restrict' }),
  },
  (t) => [
    primaryKey({ columns: [t.versionId, t.elementKind, t.elementId] }),
    index('roadmap_version_link_bucket_id_idx').on(t.bucketId),
    check('roadmap_version_link_kind_check', sql`${t.elementKind} in ('node', 'edge')`),
  ],
)

/** The same for a bucket version's document, since a bucket can link to the items of another. */
export const bucketVersionLink = pgTable(
  'bucket_version_link',
  {
    /** The bucket version whose document has the link. */
    versionId: uuid('version_id')
      .notNull()
      .references(() => bucketVersion.id, { onDelete: 'cascade' }),
    /** `node` for a linked step, `edge` for a linked connector. */
    elementKind: text('element_kind').notNull(),
    /** The step's or connector's id in the document. */
    elementId: text('element_id').notNull(),
    /** The bucket it is linked to. */
    bucketId: uuid('bucket_id')
      .notNull()
      .references(() => bucket.id, { onDelete: 'restrict' }),
  },
  (t) => [
    primaryKey({ columns: [t.versionId, t.elementKind, t.elementId] }),
    index('bucket_version_link_bucket_id_idx').on(t.bucketId),
    check('bucket_version_link_kind_check', sql`${t.elementKind} in ('node', 'edge')`),
  ],
)

/** The words readers see that each organisation names differently (see LABELS in graph-core). A key with no row shows its default. */
export const siteLabel = pgTable(
  'site_label',
  {
    /** The label's key (graph-core's `LabelKey`). */
    key: text('key').primaryKey(),
    /** What it says instead of the default: 1 to 40 characters. */
    value: text('value').notNull(),
  },
  (t) => [check('site_label_value_check', sql`char_length(${t.value}) between 1 and 40`)],
)

/**
 * Everyone who has signed in. Identity lives with the OpenID Connect provider; this row holds what Purratrix itself knows about the person.
 * Their attribute values (what they said about themselves, or what an admin or the provider set) are in `member_attribute`.
 */
export const appUser = pgTable('app_user', {
  /** The person's id. */
  id: uuid('id').primaryKey().default(sql`uuidv7()`),
  /** The provider's issuer and subject, `<iss>|<sub>`: the stable key for a person. Null only for accounts made before single sign-on. */
  subject: text('subject').unique('app_user_subject_key'),
  /** Always stored lower case and trimmed. Copied from the provider at each sign-in; never used to authenticate. */
  email: text('email').notNull().unique('app_user_email_key'),
  /** What the person asked to be called. Shown in the header and on the profile. */
  name: text('name').notNull().default(''),
  /** Roles granted in Purratrix by an admin. */
  roles: text('roles').array().notNull().default(sql`'{}'::text[]`),
  /** Roles the identity provider asserted at the last sign-in (see OIDC_ROLES_CLAIM). Replaced at every sign-in, never edited here. */
  providerRoles: text('provider_roles').array().notNull().default(sql`'{}'::text[]`),
  /** A disabled account cannot sign in and its sessions end at once. */
  disabled: boolean('disabled').notNull().default(false),
  /** Their IANA time zone, which decides which day is "today" for them. Null means the site's (SITE_TIME_ZONE). */
  timeZone: text('time_zone'),
  /** How many days before a deadline reminders go out, such as {14, 3, 1}. 0 is the day itself. Applies to every roadmap they turned reminders on for. */
  /** SHA-256 (base64url) of their private calendar feed's token, or null when they have no feed. The token itself is shown once, when made. */
  calendarTokenHash: text('calendar_token_hash').unique('app_user_calendar_token_hash_key'),
  reminderDays: integer('reminder_days').array().notNull().default(sql`'{14,3,1}'::integer[]`),
  /** When they last signed in; empty if never. */
  lastSignInAt: timestamp('last_sign_in_at', { precision: 3 }),
  /** When the account was made: at their first sign-in, or when an admin added them. */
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
    /** The reader. */
    userId: uuid('user_id')
      .notNull()
      .references(() => appUser.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The roadmap. */
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** Whether steps that do not apply are left out of the map (true) or only faded (false). */
    hideInapplicable: boolean('hide_inapplicable').notNull().default(false),
    /** When they started on this roadmap, as they gave it: what relative deadlines ("within two years of starting") count from. */
    startedOn: date('started_on'),
    /** Whether they asked for deadline reminders by email for this roadmap. Off until they turn it on. */
    remind: boolean('remind').notNull().default(false),
    /** When they started following it. */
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
    /** The reader. */
    userId: uuid('user_id')
      .notNull()
      .references(() => appUser.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The roadmap. */
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The step's id in the roadmap's document. */
    nodeId: text('node_id').notNull(),
    /** `in_progress`, `done` or `skipped`. */
    status: text('status').notNull(),
    /** The day a step was marked done (null for any other mark): what deadlines counted from finishing this step count from. */
    doneOn: date('done_on'),
    /** When it was last marked. */
    updatedAt: timestamp('updated_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.roadmapId, t.nodeId] }),
    check('step_progress_status_check', sql`${t.status} in ('in_progress', 'done', 'skipped')`),
  ],
)

/**
 * The reminders already sent, so the same one never goes twice. A reminder is for one deadline (a step and the date it falls on) at one lead (so many
 * days before). When a deadline moves to another date, its reminders start again for the new date.
 */
export const reminderSent = pgTable(
  'reminder_sent',
  {
    /** Who it went to. */
    userId: uuid('user_id')
      .notNull()
      .references(() => appUser.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The roadmap. */
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The step's id in the roadmap's document. */
    nodeId: text('node_id').notNull(),
    /** The date the deadline fell on when the reminder went. */
    dueDate: date('due_date', { mode: 'string' }).notNull(),
    /** Which of the person's reminder days it was for: 14 means "two weeks before". */
    leadDays: integer('lead_days').notNull(),
    /** When it went. */
    sentAt: timestamp('sent_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.roadmapId, t.nodeId, t.dueDate, t.leadDays] })],
)

/**
 * The days a person was sent their reminder email, at most one a day by their own calendar. The row is written before sending, as a claim, so two
 * workers never send the same email, and removed again if sending fails, so the next hour tries again.
 */
export const reminderDigest = pgTable(
  'reminder_digest',
  {
    /** Who it went to. */
    userId: uuid('user_id')
      .notNull()
      .references(() => appUser.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The day in their time zone. */
    localDate: date('local_date', { mode: 'string' }).notNull(),
    /** When it went. */
    sentAt: timestamp('sent_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.localDate] })],
)

/**
 * The unsubscribe links in reminder emails. Each email gets new random tokens, and only their SHA-256 is kept, so a link still works after later
 * emails, and a database leak gives none away. Links are removed after 180 days.
 */
export const reminderLink = pgTable(
  'reminder_link',
  {
    /** SHA-256 of the token, base64url. */
    tokenHash: text('token_hash').primaryKey(),
    /** Whose reminders it turns off. */
    userId: uuid('user_id')
      .notNull()
      .references(() => appUser.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** For which roadmap; null for every roadmap (the email's one-click link). */
    roadmapId: uuid('roadmap_id').references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** When the email with it went. */
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [index('reminder_link_created_at_idx').on(t.createdAt)],
)

/**
 * An attribute editors define: a question about a person that steps can depend on (residency, seniority, team). A choice attribute's options are its
 * cohorts. `key` is what step conditions in documents refer to, so it never changes; archive an attribute instead of deleting it.
 */
export const attribute = pgTable(
  'attribute',
  {
    /** The attribute's id. */
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    /** Its key, which step conditions in documents refer to. Never changes once made. */
    key: text('key').notNull().unique('attribute_key_key'),
    /** Its name, such as Residency. */
    name: text('name').notNull(),
    /** The question a person is asked, as a sentence. */
    question: text('question').notNull(),
    /** What the people are called in a sentence ("students", "engineers"), for text such as "International students only". */
    noun: text('noun').notNull(),
    /** choice: one of the options; number: a number between `min` and `max`. */
    kind: text('kind').notNull().default('choice'),
    min: doublePrecision('min'),
    max: doublePrecision('max'),
    /** For a number: the hint in the empty field. */
    placeholder: text('placeholder'),
    /** Who gives the value: the person (self), an admin, or the identity provider at sign-in (idp, read from `idp_claim`). */
    source: text('source').notNull().default('self'),
    /** For `idp`: the sign-in claim the value is read from. */
    idpClaim: text('idp_claim'),
    /** Order in the admin's list. */
    position: integer('position').notNull().default(0),
    /** `active` or `archived`. */
    state: text('state').notNull().default('active'),
    /** When it was made. */
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    check('attribute_key_check', sql`${t.key} ~ '^[a-z][a-z0-9_]{0,39}$'`),
    check('attribute_kind_check', sql`${t.kind} in ('choice', 'number')`),
    check('attribute_source_check', sql`${t.source} in ('self', 'admin', 'idp')`),
    check('attribute_idp_claim_check', sql`(${t.source} = 'idp') = (${t.idpClaim} is not null)`),
    check('attribute_state_check', sql`${t.state} in ('active', 'archived')`),
  ],
)

/** One option of a choice attribute: a cohort, such as International. `idp_value` is the claim value that puts someone in it when the source is idp. */
export const attributeOption = pgTable(
  'attribute_option',
  {
    /** The option's id. */
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    /** The attribute it is an option of. */
    attributeId: uuid('attribute_id')
      .notNull()
      .references(() => attribute.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** Its key, which step conditions refer to. Never changes once made. */
    key: text('key').notNull(),
    /** Its name, such as International. */
    label: text('label').notNull(),
    /** How a person says it about themselves, for the button that gives it: "I am an international student". */
    statement: text('statement'),
    /** For an `idp` attribute: the claim value that puts someone in this option. */
    idpValue: text('idp_value'),
    /** Order among the attribute's options. */
    position: integer('position').notNull().default(0),
  },
  (t) => [
    unique('attribute_option_attribute_id_key_key').on(t.attributeId, t.key),
    // Lets member_attribute check that an option belongs to the attribute it is stored under.
    unique('attribute_option_id_attribute_id_key').on(t.id, t.attributeId),
    check('attribute_option_key_check', sql`${t.key} ~ '^[a-z0-9][a-z0-9_]{0,39}$'`),
  ],
)

/** A person's value for one attribute: an option of it, or a number. `source` says who set it; only the person changes their own `self` values. */
export const memberAttribute = pgTable(
  'member_attribute',
  {
    /** The person. */
    userId: uuid('user_id')
      .notNull()
      .references(() => appUser.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The attribute. */
    attributeId: uuid('attribute_id')
      .notNull()
      .references(() => attribute.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** Their option, for a choice attribute. */
    optionId: uuid('option_id'),
    numberValue: doublePrecision('number_value'),
    /** Who set it: `self`, `admin` or `idp`. */
    source: text('source').notNull(),
    /** When it was last set. */
    updatedAt: timestamp('updated_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.attributeId] }),
    foreignKey({ name: 'member_attribute_option_fk', columns: [t.optionId, t.attributeId], foreignColumns: [attributeOption.id, attributeOption.attributeId] })
      .onDelete('cascade')
      .onUpdate('cascade'),
    check('member_attribute_one_value_check', sql`(${t.optionId} is null) <> (${t.numberValue} is null)`),
    check('member_attribute_source_check', sql`${t.source} in ('self', 'admin', 'idp')`),
  ],
)

/**
 * A document an editor gave the authoring assistant for a roadmap: an uploaded file or a web page. Only its text is kept, page by page, with a hash of
 * what was read so a later check can tell whether it changed. The original file is not kept.
 */
export const roadmapSource = pgTable(
  'roadmap_source',
  {
    /** The source's id. */
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    /** The roadmap it is a source for. */
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** `file` for an upload, `url` for a web page. */
    kind: text('kind').notNull(),
    /** The file's name or the page's title, as shown to editors. */
    name: text('name').notNull(),
    /** Where a web page was fetched from; empty for files. */
    url: text('url'),
    /** The type the text was read as, such as `application/pdf`. */
    contentType: text('content_type').notNull(),
    /** Hex SHA-256 of the bytes that were read. */
    sha256: text('sha256').notNull(),
    /** The text, one string a page (a file with no pages is one page). */
    textPages: jsonb('text_pages').notNull(),
    /** How many characters of text were read. */
    chars: integer('chars').notNull(),
    /** When the text was read. */
    fetchedAt: timestamp('fetched_at', { precision: 3 }).notNull().defaultNow(),
    /** Why the last re-check could not read it, as an error code; empty when it could. */
    checkError: text('check_error'),
    /** The editor who added it; empty once their account is gone. */
    createdBy: uuid('created_by').references(() => appUser.id, { onDelete: 'set null', onUpdate: 'cascade' }),
    /** When it was added. */
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    index('roadmap_source_roadmap_id_idx').on(t.roadmapId),
    check('roadmap_source_kind_check', sql`${t.kind} in ('file', 'url')`),
    check('roadmap_source_url_check', sql`(${t.kind} = 'url') = (${t.url} is not null)`),
    check('roadmap_source_name_check', sql`length(${t.name}) between 1 and 200`),
  ],
)

/**
 * Which source a step of a roadmap's draft came from, and where in it. Kept here and not in the document, which holds no database ids. A row whose step
 * is gone from the document is simply not shown.
 */
export const stepSource = pgTable(
  'step_source',
  {
    /** The citation's id. */
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    /** The roadmap whose draft has the step. */
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The step's id in the document. */
    nodeId: text('node_id').notNull(),
    /** The source it came from. */
    sourceId: uuid('source_id')
      .notNull()
      .references(() => roadmapSource.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The page, from 1, when the source has pages. */
    page: integer('page'),
    /** A short exact quote that supports it. */
    quote: text('quote'),
  },
  (t) => [index('step_source_roadmap_node_idx').on(t.roadmapId, t.nodeId), check('step_source_quote_check', sql`length(${t.quote}) <= 300`)],
)

/**
 * One request to the assistant and what it proposed. Nothing it proposes touches the roadmap until a person applies it to the draft (see
 * applyAssistantRun), so a run can be read, applied or thrown away.
 */
export const assistantRun = pgTable(
  'assistant_run',
  {
    /** The run's id. */
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    /** The roadmap it is for. */
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** `draft` (from sources), `revise` (change the draft), `recheck` (scheduled check of sources) or `agent` (edits by an editor's own agent over MCP). */
    kind: text('kind').notNull(),
    /** `queued`, `running`, `ready` (to review), `applied`, `discarded` or `failed`. */
    status: text('status').notNull().default('queued'),
    /** What the editor asked for. */
    instruction: text('instruction'),
    /** The draft's rev the run started from: applying fails if the draft has moved on since. */
    baseRev: integer('base_rev'),
    /** The proposed document, without database ids (bucket links stay as the document has them). */
    proposalDoc: jsonb('proposal_doc'),
    /** New attributes, periods and kinds of deadline the proposal uses, for a person to accept or not. */
    proposedConfig: jsonb('proposed_config'),
    /** Node ids and what they cite, by the source's number in assistant_run_source. */
    citations: jsonb('citations'),
    /** For a revision: the steps and tasks it adds, changes and removes, worked out when it finished, so the review still shows them after the draft moves on. */
    changes: jsonb('changes'),
    /** What the model says it did. */
    summary: text('summary'),
    /** Tokens sent to the model. */
    tokensIn: integer('tokens_in').notNull().default(0),
    /** Tokens received from it. */
    tokensOut: integer('tokens_out').notNull().default(0),
    /** Why it failed or stopped early, as a code (never the provider's text). */
    errorCode: text('error_code'),
    /** The editor who started it; empty once their account is gone. */
    createdBy: uuid('created_by').references(() => appUser.id, { onDelete: 'set null', onUpdate: 'cascade' }),
    /** When it was started. */
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
    /** When it finished, failed or was stopped. */
    finishedAt: timestamp('finished_at', { precision: 3 }),
    /** When it last changed. An agent's proposal that has sat untouched for long is closed, so it doesn't hold the roadmap. */
    updatedAt: timestamp('updated_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    index('assistant_run_roadmap_id_idx').on(t.roadmapId, t.createdAt),
    check('assistant_run_kind_check', sql`${t.kind} in ('draft', 'revise', 'recheck', 'agent')`),
    check('assistant_run_status_check', sql`${t.status} in ('queued', 'running', 'ready', 'applied', 'discarded', 'failed')`),
    check('assistant_run_instruction_check', sql`length(${t.instruction}) <= 2000`),
  ],
)

/** The sources a run was given, by the number the model saw them under ("source 2, page 4"). Citations refer to these numbers. */
export const assistantRunSource = pgTable(
  'assistant_run_source',
  {
    /** The run. */
    runId: uuid('run_id')
      .notNull()
      .references(() => assistantRun.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** The number the model saw the source under, from 1. */
    number: integer('number').notNull(),
    /** The source. */
    sourceId: uuid('source_id')
      .notNull()
      .references(() => roadmapSource.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.runId, t.number] })],
)

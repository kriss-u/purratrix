import { sql } from 'drizzle-orm'
import { boolean, check, date, doublePrecision, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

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
 * A place in the tree readers browse: a school, a department, a program, a degree level, a track. Any organisation names its own levels, so the
 * table does not know what each level means. The tree is at most four deep and has no loops; a trigger (migration 0021) enforces both, and the API
 * checks first to give a clear message (categoryTree.ts).
 */
/** A period a term can be in, such as Fall, Q1 or Cohort A, in the order admins list them. The key is fixed once made. */
export const period = pgTable(
  'period',
  {
    key: text('key').primaryKey(),
    name: text('name').notNull(),
    /** What it is for, in plain text, for editors and the assistant (see description.ts). */
    description: text('description'),
    position: integer('position').notNull().default(0),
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
    key: text('key').primaryKey(),
    name: text('name').notNull(),
    /** What it is for, in plain text, for editors and the assistant (see description.ts). */
    description: text('description'),
    position: integer('position').notNull().default(0),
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
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    name: text('name').notNull(),
    /** What it is for, in plain text, for editors and the assistant (see description.ts). */
    description: text('description'),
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
    scheduleId: uuid('schedule_id')
      .notNull()
      .references(() => schedule.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deadlineTypeKey: text('deadline_type_key')
      .notNull()
      .references(() => deadlineType.key, { onDelete: 'cascade', onUpdate: 'cascade' }),
    periodKey: text('period_key')
      .notNull()
      .references(() => period.key, { onDelete: 'cascade', onUpdate: 'cascade' }),
    month: integer('month').notNull(),
    day: integer('day').notNull(),
    yearOffset: integer('year_offset').notNull().default(0),
  },
  (t) => [
    primaryKey({ name: 'deadline_rule_pkey', columns: [t.scheduleId, t.deadlineTypeKey, t.periodKey] }),
    check('deadline_rule_month_check', sql`${t.month} between 1 and 12`),
    check('deadline_rule_day_check', sql`${t.day} between 1 and 31`),
    check('deadline_rule_year_offset_check', sql`${t.yearOffset} between -2 and 1`),
  ],
)

export const category = pgTable(
  'category',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    parentId: uuid('parent_id'),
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
    state: text('state').notNull().default('active'),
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

export const roadmap = pgTable('roadmap', {
  id: uuid('id').primaryKey().default(sql`uuidv7()`),
  slug: text('slug').notNull().unique('roadmap_slug_key'),
  title: text('title').notNull(),
  /** Where the roadmap is listed. A category that holds roadmaps cannot be deleted. */
  categoryId: uuid('category_id')
    .notNull()
    .references(() => category.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
  context: jsonb('context').notNull().default({}),
  /** A schedule for this roadmap alone, in place of the one its category passes down. Empty follows the category. */
  scheduleId: uuid('schedule_id').references(() => schedule.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
  /** The term the roadmap is for: a period and a year, such as Fall 2027. Both empty until one is chosen. */
  periodKey: text('period_key').references(() => period.key, { onDelete: 'restrict', onUpdate: 'cascade' }),
  termYear: integer('term_year'),
  /** When true the term, schedule and deadline dates cannot be changed. Publishing locks them, and an editor can unlock them. */
  deadlinesLocked: boolean('deadlines_locked').notNull().default(false),
  publishedVersionId: uuid('published_version_id'),
  /**
   * Who can open the published roadmap: everyone (guests too), anyone signed in, or only people whose attributes match `accessCondition`. The API
   * enforces it everywhere a roadmap is read (see access.ts).
   */
  access: text('access').notNull().default('public'),
  /** For `cohorts`: clauses on admin- or sign-in-set attributes, by attribute and option key (never ids), that must all hold. */
  accessCondition: jsonb('access_condition').notNull().default([]),
  createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
}, (t) => [
  check('roadmap_access_check', sql`${t.access} in ('public', 'signedIn', 'cohorts')`),
  check('roadmap_term_check', sql`(${t.periodKey} is null) = (${t.termYear} is null) and (${t.termYear} is null or ${t.termYear} between 2000 and 2200)`),
])

/** The date of each kind of deadline for a roadmap's term. They start as the schedule's dates and can be edited one by one. */
export const roadmapDeadline = pgTable(
  'roadmap_deadline',
  {
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deadlineTypeKey: text('deadline_type_key')
      .notNull()
      .references(() => deadlineType.key, { onDelete: 'restrict', onUpdate: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
  },
  (t) => [primaryKey({ name: 'roadmap_deadline_pkey', columns: [t.roadmapId, t.deadlineTypeKey] })],
)

export const roadmapVersion = pgTable(
  'roadmap_version',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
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
  id: uuid('id').primaryKey().default(sql`uuidv7()`),
  slug: text('slug').notNull().unique('bucket_slug_key'),
  title: text('title').notNull(),
  state: text('state').notNull().default('active'),
  createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
})

export const bucketVersion = pgTable(
  'bucket_version',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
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
 * The bucket links in a roadmap version's document: which bucket each linked step (`node`) or connector (`edge`) comes from. The document keeps the
 * rest of the link (the master's id and the anchor) but not the bucket id, so no database id is stored in JSON, the database refuses to delete a bucket
 * that anything links to, and "which roadmaps use this bucket" is a join. Links are merged back into the document whenever it is read.
 */
export const roadmapVersionLink = pgTable(
  'roadmap_version_link',
  {
    versionId: uuid('version_id')
      .notNull()
      .references(() => roadmapVersion.id, { onDelete: 'cascade' }),
    elementKind: text('element_kind').notNull(),
    elementId: text('element_id').notNull(),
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
    versionId: uuid('version_id')
      .notNull()
      .references(() => bucketVersion.id, { onDelete: 'cascade' }),
    elementKind: text('element_kind').notNull(),
    elementId: text('element_id').notNull(),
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
    key: text('key').primaryKey(),
    value: text('value').notNull(),
  },
  (t) => [check('site_label_value_check', sql`char_length(${t.value}) between 1 and 40`)],
)

/**
 * Everyone who has signed in. Identity lives with the OpenID Connect provider; this row holds what Purratrix itself knows about the person.
 * Their attribute values (what they said about themselves, or what an admin or the provider set) are in `member_attribute`.
 */
export const appUser = pgTable('app_user', {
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
    /** When they started on this roadmap, as they gave it: what relative deadlines ("within two years of starting") count from. */
    startedOn: date('started_on'),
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
    /** The day a step was marked done (null for any other mark): what deadlines counted from finishing this step count from. */
    doneOn: date('done_on'),
    updatedAt: timestamp('updated_at', { precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.roadmapId, t.nodeId] }),
    check('step_progress_status_check', sql`${t.status} in ('in_progress', 'done', 'skipped')`),
  ],
)

/**
 * An attribute editors define: a question about a person that steps can depend on (residency, seniority, team). A choice attribute's options are its
 * cohorts. `key` is what step conditions in documents refer to, so it never changes; archive an attribute instead of deleting it.
 */
export const attribute = pgTable(
  'attribute',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    key: text('key').notNull().unique('attribute_key_key'),
    name: text('name').notNull(),
    /** The question a person is asked, as a sentence. */
    question: text('question').notNull(),
    /** What the people are called in a sentence ("students", "engineers"), for text such as "International students only". */
    noun: text('noun').notNull(),
    /** choice: one of the options; number: a number between `min` and `max`. */
    kind: text('kind').notNull().default('choice'),
    min: doublePrecision('min'),
    max: doublePrecision('max'),
    placeholder: text('placeholder'),
    /** Who gives the value: the person (self), an admin, or the identity provider at sign-in (idp, read from `idp_claim`). */
    source: text('source').notNull().default('self'),
    idpClaim: text('idp_claim'),
    position: integer('position').notNull().default(0),
    state: text('state').notNull().default('active'),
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
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    attributeId: uuid('attribute_id')
      .notNull()
      .references(() => attribute.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    key: text('key').notNull(),
    label: text('label').notNull(),
    /** How a person says it about themselves, for the button that gives it: "I am an international student". */
    statement: text('statement'),
    idpValue: text('idp_value'),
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
    userId: uuid('user_id')
      .notNull()
      .references(() => appUser.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    attributeId: uuid('attribute_id')
      .notNull()
      .references(() => attribute.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    optionId: uuid('option_id'),
    numberValue: doublePrecision('number_value'),
    source: text('source').notNull(),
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
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    kind: text('kind').notNull(),
    name: text('name').notNull(),
    /** Where a web page was fetched from; empty for files. */
    url: text('url'),
    contentType: text('content_type').notNull(),
    /** Hex SHA-256 of the bytes that were read. */
    sha256: text('sha256').notNull(),
    /** The text, one string a page (a file with no pages is one page). */
    textPages: jsonb('text_pages').notNull(),
    chars: integer('chars').notNull(),
    fetchedAt: timestamp('fetched_at', { precision: 3 }).notNull().defaultNow(),
    createdBy: uuid('created_by').references(() => appUser.id, { onDelete: 'set null', onUpdate: 'cascade' }),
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
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    nodeId: text('node_id').notNull(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => roadmapSource.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    page: integer('page'),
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
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    roadmapId: uuid('roadmap_id')
      .notNull()
      .references(() => roadmap.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    kind: text('kind').notNull(),
    status: text('status').notNull().default('queued'),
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
    summary: text('summary'),
    tokensIn: integer('tokens_in').notNull().default(0),
    tokensOut: integer('tokens_out').notNull().default(0),
    errorCode: text('error_code'),
    createdBy: uuid('created_by').references(() => appUser.id, { onDelete: 'set null', onUpdate: 'cascade' }),
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { precision: 3 }),
  },
  (t) => [
    index('assistant_run_roadmap_id_idx').on(t.roadmapId, t.createdAt),
    check('assistant_run_kind_check', sql`${t.kind} in ('draft', 'revise', 'recheck')`),
    check('assistant_run_status_check', sql`${t.status} in ('queued', 'running', 'ready', 'applied', 'discarded', 'failed')`),
    check('assistant_run_instruction_check', sql`length(${t.instruction}) <= 2000`),
  ],
)

/** The sources a run was given, by the number the model saw them under ("source 2, page 4"). Citations refer to these numbers. */
export const assistantRunSource = pgTable(
  'assistant_run_source',
  {
    runId: uuid('run_id')
      .notNull()
      .references(() => assistantRun.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    number: integer('number').notNull(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => roadmapSource.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.runId, t.number] })],
)

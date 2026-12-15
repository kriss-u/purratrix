/**
 * The values the GraphQL object types are resolved from: what the services return, before the API maps database ids to public ones. Each type here
 * backs one object type in `refs.ts`, named in its comment.
 *
 * @module
 */

/** A registry entry as the admin pages edit it: backs `RegistryEntry`. */
export type RegistryEntryShape = {
  /** What it describes: `node` for a node type, `connector` for a connector type. */
  kind: string
  /** Its key, which documents store. Never changes once made. */
  key: string
  /** How it is drawn: a node or connector spec (see graph-core's `NodeSpec` and `ConnectorSpec`). */
  spec: unknown
  /** `active` or `archived`. */
  state: string
  /** The key that picks it from the keyboard in the editor, if any. */
  keyboardShortcut: string | null
}

/** A roadmap in the admin's list: backs `RoadmapSummary`. */
export type RoadmapSummaryShape = {
  /** The roadmap's database id. */
  id: string
  /** The last part of its web address, `/roadmaps/<slug>`. */
  slug: string
  /** Its title. */
  title: string
  /** The database id of the category it is listed under. */
  categoryId: string
  /** That category's path from the top of the tree: `['Engineering', 'Computer Science', "Master's"]`. */
  categoryPath: string[]
  /** The key of its term's period, when it has a term. */
  periodKey: string | null
  /** Its term's year, when it has a term. */
  termYear: number | null
  /** The database id of its published version, or null when it isn't published. */
  publishedVersionId: string | null
  /** Who can open it: `public`, `signedIn` or `cohorts`. */
  access: string
  /** For `cohorts`: the condition clauses a person must meet. */
  accessCondition: unknown
}

/** A kind of deadline or a period, as the Schedules admin lists them: backs `DeadlineType` and `Period`. */
export type KeyedEntryShape = {
  /** Its key, which steps or terms store. Never changes once made. */
  key: string
  /** Its name. */
  name: string
  /** What it is for, in plain text, if anyone wrote it. */
  description: string | null
  /** Where it comes in the admin's list; lower comes first. */
  position: number
  /** `active` or `archived`. */
  state: string
  /** How many roadmaps use it. */
  inUse: number
}

/** A schedule: backs `Schedule`. */
export type ScheduleShape = {
  /** The schedule's database id. */
  id: string
  /** Its name. */
  name: string
  /** What it is for, in plain text, if anyone wrote it. */
  description: string | null
  /** When each kind of deadline falls in each period (graph-core's `ScheduleRules`). */
  rules: unknown
  /** How many categories name it themselves. */
  categories: number
  /** How many roadmaps name it themselves. */
  roadmaps: number
}

/** The schedule a category or roadmap follows: backs `ScheduleUse`. */
export type ScheduleUseShape = {
  /** The schedule's database id. */
  id: string
  /** Its name. */
  name: string
  /** Whether it is passed down from a category above rather than set here. */
  inherited: boolean
  /** The name of the category that set it, when it is inherited. */
  from?: string | null
}

/** A roadmap on a category card: backs `CategoryCardRoadmap`. */
export type CategoryCardRoadmapShape = {
  /** The last part of its web address. */
  slug: string
  /** Its title. */
  title: string
}

/** A reader's own copy of a roadmap: backs `PersonalRoadmap`. */
export type PersonalShape = {
  /** The roadmap's database id. */
  roadmapId: string
  /** Whether steps that are not for them are left out of the map (true) or only faded. */
  hideInapplicable: boolean
  /** When they started on the roadmap, as an ISO date, if they said. */
  startedOn: string | null
  /** Whether they asked for deadline reminders by email. */
  remind: boolean
}

/** A published roadmap as readers get it: backs `PublishedRoadmap`. */
export type PublishedRoadmapShape = {
  /** The roadmap's database id. */
  id: string
  /** The last part of its web address. */
  slug: string
  /** Its title. */
  title: string
  /** Its category's path from the top of the tree. */
  categoryPath: string[]
  /** The compiled graph (graph-core's `CompiledGraph`), with bucket ids still the database's. */
  graph: unknown
}

/** The schedule a draft or term follows, as `Draft` and `TermState` report it. */
export type DraftSchedule = {
  /** The schedule's database id. */
  id: string
  /** Its name. */
  name: string
  /** Whether it comes from the roadmap's category rather than the roadmap. */
  inherited: boolean
  /** The name of the category it comes from, when inherited. */
  from: string | null
}

/** A roadmap's draft as the editor opens it: backs `Draft`. */
export type DraftShape = {
  /** The roadmap's database id. */
  roadmapId: string
  /** The draft version's database id. */
  versionId: string
  /** The draft's revision: saving needs the one it was read at, so two editors never overwrite each other. */
  rev: number
  /** The document (graph-core's `RoadmapDoc`), with bucket ids still the database's. */
  doc: unknown
  /** What compiling it found (graph-core's `CompileIssue` list). */
  issues: unknown
  /** The roadmap's title. */
  title: string
  /** Its category's path from the top of the tree. */
  categoryPath: string[]
  /** Its term, `{ period, year }`, or null. */
  term: unknown
  /** The date of each kind of deadline for its term, by key. */
  termDates: unknown
  /** The schedule its dates come from. */
  schedule: DraftSchedule | null
  /** The schedule it picked itself, rather than following its category. */
  ownScheduleId: string | null
  /** Whether its term, schedule and dates are locked. Publishing locks them, so readers' dates don't move by accident; an editor can unlock them. */
  deadlinesLocked: boolean
  /** Whether a version of it is published. */
  isPublished: boolean
  /** Who can open it: `public`, `signedIn` or `cohorts`. */
  access: string
  /** For `cohorts`: the condition clauses a person must meet. */
  accessCondition: unknown
}

/** A roadmap's term and dates after a change: backs `TermState`. */
export type TermStateShape = {
  /** Its term, `{ period, year }`, or null. */
  term: unknown
  /** The schedule its dates come from. */
  schedule: DraftSchedule | null
  /** The schedule it picked itself, rather than following its category. */
  ownScheduleId: string | null
  /** The date of each kind of deadline for its term, by key. */
  termDates: unknown
  /** Whether its term, schedule and dates are locked (see `DraftShape.deadlinesLocked`). */
  locked: boolean
}

/** What saving a draft returns: backs `SaveDraftResult`. */
export type SaveResultShape = {
  /** The draft's new revision. */
  rev: number
  /** What compiling it found. */
  issues: unknown
}

/** What discarding a draft returns: backs `DiscardDraftResult`. */
export type DiscardResultShape = {
  /** The fresh draft's revision. */
  rev: number
  /** The fresh draft's document: a copy of the published one. */
  doc: unknown
}

/** The draft an editor carries on in once its draft has been published: backs `NextDraft`. */
export type NextDraft = {
  /** Its revision. */
  rev: number
  /** Its version's database id. */
  versionId: string
}

/** What publishing a roadmap returns: backs `PublishResult`. */
export type PublishResultShape = {
  /** Whether it was published. */
  ok: boolean
  /** Whether it waits for the editor to confirm holding back steps that are off the route. */
  needsConfirm: boolean
  /** What compiling it found. */
  issues: unknown
  /** The ids of the steps that are off the route, which the map still shows but editors should look at. */
  heldBack: string[]
  /** The new draft, when it was published. */
  draft?: NextDraft
}

/** A bucket of reusable steps in the admin's list: backs `Bucket`. */
export type BucketShape = {
  /** The bucket's database id. */
  id: string
  /** The last part of its address in the admin. */
  slug: string
  /** Its title. */
  title: string
  /** `active` or `archived`. */
  state: string
  /** Whether a version of it is published. */
  isPublished: boolean
  /** How many items it has. */
  items: number
  /** How many roadmaps link to it. */
  inUse: number
}

/** A bucket's draft as its editor opens it: backs `BucketDraft`. */
export type BucketDraftShape = {
  /** The bucket's database id. */
  bucketId: string
  /** The draft version's database id. */
  versionId: string
  /** The draft's revision. */
  rev: number
  /** The document, with bucket ids still the database's. */
  doc: unknown
  /** The bucket's title. */
  title: string
  /** What is wrong with it, in words. */
  problems: string[]
  /** Whether a version of it is published. */
  isPublished: boolean
}

/** A bucket's newest published version: backs `PublishedBucket`. */
export type PublishedBucketShape = {
  /** The bucket's database id. */
  id: string
  /** Its title. */
  title: string
  /** Its published document. */
  doc: unknown
}

/** What saving a bucket's draft returns: backs `SaveBucketResult`. */
export type SaveBucketResultShape = {
  /** The draft's new revision. */
  rev: number
  /** What is wrong with it, in words. */
  problems: string[]
}

/** What publishing a bucket returns: backs `PublishBucketResult`. */
export type PublishBucketResultShape = {
  /** Whether it was published. */
  ok: boolean
  /** What stopped it, in words. */
  problems: string[]
  /** Roadmaps that link to steps this version removes, which have to change first. */
  blockedRoadmaps: string[]
  /** The new draft, when it was published. */
  draft?: NextDraft
}

/** Who can open a roadmap: backs `RoadmapAccess`. */
export type RoadmapAccessShape = {
  /** `public`, `signedIn` or `cohorts`. */
  access: string
  /** For `cohorts`: the condition clauses a person must meet. */
  accessCondition: unknown
}

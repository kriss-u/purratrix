# RFC: Implementation plan for the Edu Career Map v1 MVP

Status: Draft for review
Date: Nov 1, 2026
Companion to: [RFC: Roadmap graph, progress tracking and authoring](./RFC_Roadmap_Graph_Progress_Authoring.md)
Design: [Hi-fi Figma file](https://www.figma.com/design/PlO7BXGTs3y8JBUErRvahx) is the source of truth. The lo-fi file is context only.

## Revision, Nov 1 (later)

Decisions made after review. Where they conflict with later sections, this block wins.

| Topic | Decision |
| --- | --- |
| GraphQL client | Apollo Client (v4) with `@apollo/client-integration-nextjs`. Server components use plain `fetch` with typed documents. |
| Hosting | Lab machine with Docker Compose: nginx, web (Next.js standalone), api, Postgres, nightly backup. Sections 3 and 12 (Vercel and AWS) are an optional later path. |
| Reach | Plain HTTP on the university host name. No TLS, no custom DNS, one host name with path routing (`/graphql` to the API, everything else to web). |
| Auth | One editor account from environment variables (`EDITOR_EMAIL`, `EDITOR_PASSWORD_HASH`), signed session cookie, no user table. Replaces section 10. |
| Terraform | Not used until a move to AWS. |
| Data | `roadmap`, `roadmap_version`, `roadmap_published`, `registry_entry`, `block` and `block_version` exist. There is no `block_usage` table: usage is read from the roadmap documents with a JSON path query, so it cannot drift from what is saved. Sources, reports and health tables are not built yet. |
| Editor | Built: React Flow canvas using the shared SVG node renderer, palette, inspector, autosave with revision conflict check, held-back flagging, publish with confirmation, New roadmap dialog. Blocks: whole blocks only, no parameters yet (see section 5.4a). Not built: single node linking, undo and redo, history, reports, Close gaps and Tidy up, node type registry editor. |
| Stages | Stage dividers carry explicit `x`, `y` and `h` in the document and edges can carry `via` waypoints, so the renderer reproduces the hi-fi layout. |

## 1. Summary

This RFC says how to build the MVP: editors author roadmaps, anyone reads them. It covers the stack, the graph data structure, shared and parameterized content, conditions, the authoring canvas, local Docker development, and a cheap AWS deployment managed by Terraform.

The central proposals:

1. Store a roadmap as a **versioned JSON document**, not as node and edge rows. Relational tables hold only what needs integrity or queries: roadmaps, versions, blocks, usage, registry, sources and reports.
2. Separate **content** from **placement**. Reusable content lives in **blocks**. A roadmap places blocks and fills their **parameters**. This is how "Apply to Computer Science" and "Apply to Physics" share one block and point to different sources.
3. **Compile** each roadmap on publish. The compiler resolves block references and parameters, drops disconnected nodes and writes a flat graph. Readers fetch only the compiled graph.
4. **Conditions** are display text in v1. The data shape for real rules (a typed attribute registry plus a small expression tree) is defined here so v2 needs no migration.
5. One pure-SVG renderer in a shared package draws the public page (server-side), the editor nodes and the SVG export. The editor canvas is React Flow.
6. Run Postgres and the API on a single small EC2 instance behind Caddy. Deploy the web app on Vercel. Terraform owns everything on AWS.

### 1.1 MVP cut inside v1

The first RFC's v1 table is larger than "authoring plus reading". For the MVP I propose this cut. Everything cut stays in the design.

| In the MVP | Not in the MVP (still v1 later, or v2) |
| --- | --- |
| Public roadmap graph, legend, step drawer, program browse, home | Public sign-up, sign-in and password reset (no email infrastructure needed) |
| Title search over programs and roadmaps | Deadlines calendar, reminders, dashboard widgets |
| Editor sign-in (editors are seeded, no self-service) | Report a problem and the reports inbox (small, first thing to add after MVP) |
| Roadmap list with Needs attention flags | Scheduled broken-link checker |
| Roadmap editor, step details, preview, history with restore, publish check | History compare view |
| Node type, connector and status registry | Progress tracking, personalization, rules (v2) |
| Blocks, linking whole blocks, the deletion rules | Linking single nodes out of a block |
| SVG export | PNG export |

## 2. Decisions at a glance

| Area | Choice | Why |
| --- | --- | --- |
| Monorepo | pnpm workspaces | One shared `graph-core` package used by API and web. |
| Database | PostgreSQL 18 (latest stable) | JSONB for documents, relational integrity for the rest. |
| ORM | Drizzle | TypeScript-first schema and queries, plain SQL migrations. |
| API server | Fastify with GraphQL Yoga | Yoga plugs into Fastify and is lighter than Apollo Server. |
| Schema | Pothos, code-first | Types flow from code. The SDL is printed to a committed file. |
| Codegen | GraphQL Code Generator, `client-preset` | Typed documents for the web app, run offline from the printed SDL. |
| GraphQL client | `fetch` with typed documents in server components, urql in the editor | Apollo Client works too. urql is lighter. No Apollo Server is needed. |
| Validation | Zod 4 in `graph-core` | One schema validates API input, the editor and the compiler. |
| Web | Next.js (App Router) | SSR and ISR for public pages, server-side gating for admin. |
| UI | Chakra UI v3, IBM Plex Sans | Matches the Figma kit. |
| Canvas | React Flow (`@xyflow/react`) | See section 7. |
| Auth | Session cookies stored in Postgres, argon2id passwords | No email flow in the MVP, so no third-party auth service. |
| Web hosting | Vercel Hobby | Free, full Next.js SSR support. |
| API hosting | One EC2 `t4g.small` with Docker Compose, Caddy for TLS | Cheapest realistic AWS option. See section 12. |
| IaC | Terraform with S3 remote state | Per your request. |

One deviation from your list: Apollo Server is not used. Yoga is the GraphQL server, so "Apollo" shows up only as an optional client.

## 3. Architecture

```mermaid
flowchart LR
  subgraph Browser
    Pub[Public roadmap page]
    Ed[Admin editor - React Flow]
  end
  subgraph Vercel
    Next[Next.js: SSR, ISR, /admin, rewrite /api/graphql]
  end
  subgraph AWS EC2
    Caddy[Caddy TLS]
    API[Fastify + Yoga + Pothos]
    PG[(PostgreSQL 18)]
  end
  S3[(S3 backups)]
  Pub --> Next
  Ed --> Next
  Next -- server fetch and proxied GraphQL --> Caddy --> API --> PG
  PG -. nightly pg_dump .-> S3
  API -- revalidate webhook --> Next
```

Key points:

- The browser only talks to the Vercel origin. Next.js rewrites `/api/graphql` to the API. Session cookies are therefore first-party on the Vercel domain, and the API needs no CORS setup and no custom domain on Vercel.
- Public pages are rendered by Next.js with ISR. Publishing calls a webhook that revalidates the roadmap's cache tag. The small API box only sees cache misses and admin traffic.

## 4. Repository layout

```
apps/
  web/            Next.js app (public pages, /admin)
  api/            Fastify, Yoga, Pothos, Drizzle
packages/
  graph-core/     Zod schemas, compile(), validate(), layout ops, SVG renderer
  ui/             Shared Chakra theme and registry-aware node components (optional split)
infra/
  bootstrap/      Terraform state bucket
  modules/api_host/
  envs/demo/
docker-compose.yml
```

`graph-core` has no I/O. It takes plain objects and returns plain objects, so the API can run it on publish and the web app can run it for live validation and preview. This is the most important package. It gets unit tests first.

## 5. Data architecture

### 5.1 Why not node and edge tables

The first RFC sketched `node`, `edge` and `link` tables. I recommend against making them the source of truth:

- A roadmap is small (tens to a few hundred nodes), always read whole and always written whole.
- Versions, history, restore and "compare" are trivial with immutable documents and painful with row-level versioning.
- Atomic publish is one pointer update.
- Editor autosave is one write.
- Node-level SQL (find a node by title, join nodes to reports) is not an MVP need. The few cross-roadmap queries we do need are served by small derived tables (section 5.8).

A graph database or recursive CTEs add cost and no benefit at this size.

### 5.2 Three layers

| Layer | Where | Written by | Read by |
| --- | --- | --- | --- |
| Source document | `roadmap_version.doc` (JSONB) | Editor | Editor, compiler |
| Compiled graph | `roadmap_published.graph` (JSONB) | Compiler on publish or on block change | Everyone else |
| Relational index | `block_usage`, `roadmap_health`, `report` | Save and compile hooks | Admin screens, deletion dialogs |

### 5.3 The source document

Shown as Zod, in `graph-core`. Stable string ids (ULID) are generated in the browser so edges can be created offline.

```ts
export const NodeContent = z.object({
  title: z.string().min(1).max(120),
  details: z.string().max(2000).default(''),
  links: z.array(z.object({
    label: z.string().max(120),
    url: z.string(),
    sourceId: z.string().optional(),
  })).default([]),
  checkedOn: z.iso.date().optional(),
  requirement: z.enum(['required', 'some']).default('required'),
  appliesTo: z.string().max(200).optional(),
  deadline: z.object({ date: z.iso.date(), type: z.string() }).optional(),
  conditionText: z.string().max(80).optional(),
  rule: RuleExpr.nullable().default(null),
})

const Placement = z.object({
  id: z.string(),
  typeKey: z.string(),
  x: z.number(), y: z.number(), w: z.number(), h: z.number(),
  stageId: z.string().optional(),
  parentId: z.string().optional(),
  anytime: z.boolean().default(false),
})

export const DocNode = z.discriminatedUnion('source', [
  Placement.extend({ source: z.literal('inline'), content: NodeContent }),
  Placement.extend({
    source: z.literal('block'),
    blockId: z.string(),
    params: z.record(z.string(), ParamValue).default({}),
  }),
])

export const RoadmapDoc = z.object({
  schemaVersion: z.literal(1),
  rootNodeId: z.string(),
  stages: z.array(z.object({ id: z.string(), label: z.string() })),
  nodes: z.array(DocNode),
  edges: z.array(z.object({
    id: z.string(),
    source: z.string(), target: z.string(),
    sourceHandle: z.string().optional(), targetHandle: z.string().optional(),
    connectorKey: z.string(),
  })),
})
```

Notes:

- A node stores only `typeKey`, as the first RFC requires. Styles come from the registry at render time.
- Containers (the alternatives box, the sub-roadmap group) are nodes whose children point at them with `parentId`. This matches React Flow's parent model.
- Stage dividers are `stages` entries, not nodes. Node membership is `stageId`. Divider positions are computed from member nodes so that "each stage hugs its content" holds.
- `rule` is reserved and always `null` in v1. See section 6.
- `mode: copy` from the first RFC's `link` entity is not a mode. Detaching a block simply expands it into inline nodes with fresh ids.

### 5.4 Content is separate from placement: blocks

This is the CMS side of the system, the equivalent of WordPress reusable blocks.

A **block** is a small graph with one entry node and one exit node, plus a **parameter schema**. A single step is a one-node block. A shared "Graduate admission" sub-roadmap is a many-node block.

A roadmap uses a block through a `source: 'block'` node. In the editor it shows as a teal sub-roadmap group with the link marker. The compiler expands it inline. Edges that point at the group are rewired to the block's entry, and edges that leave it start from the block's exit. Users see ordinary nodes and no "open other roadmap" click, as the first RFC requires.

A block is a graph, so it has the same document shape (`RoadmapDoc`) plus `entryNodeId`, `exitNodeId` and `paramsSchema`. The same canvas edits both. A block editor is the roadmap editor in "block mode".

### 5.4a Blocks always follow the latest published version

Decision: a roadmap never pins a block version. It always uses the newest published version, so there is exactly one copy of a shared rule and the copies cannot drift apart. Pinning was rejected because it recreates the problem blocks exist to solve: each roadmap would sit on its own old copy until someone remembers to upgrade it.

What keeps this safe:

- A block has a draft and a published version. Editing the draft changes nothing for roadmaps. **Publishing** the block is the moment every roadmap that places it changes.
- Publishing is refused when the block itself is not ready (no steps, no entry or exit step, an unknown node type) or when a published roadmap that places it would stop compiling. The refusal names the roadmaps. This is the impact check.
- When publishing succeeds, every published roadmap that places the block is compiled again in the same request. Drafts need nothing: they compile against the newest published block each time they are checked.
- Renaming a block also compiles its published roadmaps again, since the title is the label of its group.
- A block that is placed in any draft or published roadmap cannot be archived. The editor removes it from those roadmaps first. The detach, remove and reconnect, and replace choices from section 5.10 are not built yet, so for now removal is manual.
- The first build covers whole blocks. It has no parameters (section 5.5 still describes the target design), no nested blocks, and no stages inside a block.

**Structure and sizes come from the block, spacing from the roadmap.** A block decides which steps exist, what they say, their types, how big each one is and what connects to what. It does not decide how far apart they sit in a roadmap. Each roadmap has a spacing preset (Compact, Balanced or Comfortable, the same one auto-arrange uses) stored in its document as `density`, and the steps of every block it places are spread with it.

- The steps are spread the way "Spread evenly" spreads the steps of a group: along a row if the block's own steps sit in one row, otherwise down a column, in the block's order, with the preset's inner space between each and the next (counting a condition pill or deadline chip). Everything is left aligned: steps line up on the left of a column or the top of a row.
- It is a pure function of the block's steps and the preset, so when a block is published every roadmap that places it is compiled again and comes out spaced by its own stored preset. Nothing about the arrangement is stored per placement.
- The group is as wide as its steps or its title need, whichever is more, up to a cap, after which the title wraps and the group grows taller. The title starts at the left, like any group's.
- Until someone picks a preset in a roadmap, it is Balanced and nothing is saved. Picking one saves it with the roadmap's draft and spreads its blocks again straight away.
- In the roadmap editor the block's steps are nodes inside the group. They cannot be renamed, retyped, deleted, rewired, moved or resized, and they cannot leave the group, because the block and the preset decide all of that.
- The block's own connection points and bends are not used, since they fit the block's own arrangement. Connectors between its steps are drawn fresh.

**Entry and exit are marked like a roadmap's start and end.** In a block, the step with the start line is where the route enters and the step with the end line is where it leaves. The server reads them from the document when it saves, so there is nothing else to set. A roadmap that places the block joins its route to the start step and carries on from the end step. The start and end lines themselves are not drawn in a roadmap.

A placement is drawn as a teal group. The compiler sizes it to the block's steps as arranged by the roadmap, so a block that grows does not overflow its group.

### 5.5 Dynamic values: parameters, context and sources

The Computer Science versus Physics case is solved with typed parameters, not free-form overrides. Overrides let copies drift, which is the thing blocks exist to prevent.

A block declares its parameters:

```json
{
  "paramsSchema": {
    "department": { "type": "string", "label": "Department", "required": true },
    "admissions": { "type": "source", "label": "Admissions page", "required": true },
    "minGpa": { "type": "number", "label": "Minimum GPA", "default": 3.0 }
  }
}
```

Its content uses `{{name}}` placeholders. That is the whole template language: plain substitution, no loops, no logic. A `source` parameter exposes `.title` and `.url`.

```json
{
  "title": "Apply to {{department}}",
  "links": [{ "label": "{{admissions.title}}", "url": "{{admissions.url}}" }]
}
```

Resolution order for each parameter, first match wins:

1. The block placement's `params` in the roadmap document.
2. The roadmap's `context`, a typed key and value map on the roadmap row (for example `department`, `admissions`, `program`). Linking a shared block into a roadmap therefore needs no typing when the names match.
3. The parameter's `default`.

Rules:

- When an editor links a block, the link dialog shows each unresolved required parameter and asks for a value.
- The publish check fails on `Unresolved parameter`, on a parameter whose value does not match its declared type, and on a placeholder that has no declared parameter.
- Placeholders are substituted into text fields only. They never change `typeKey`, structure or edges. This keeps blocks predictable and keeps the template language from growing into a programming language.
- `{{...}}` values are inserted as plain text and then rendered as restricted Markdown. A parameter cannot inject markup.

**Sources.** A `source` is a first-class record: `id`, `title`, `url`, `lastCheckedOn`, `linkStatus`. A node link can point at a source by id instead of holding a raw URL, and a parameter can have type `source`. Benefits: one place to fix a changed URL, one place for the link checker, and "date last checked" can be set once. The compiler copies the resolved title and URL into the compiled node, so readers never join.

### 5.6 The compiler

```ts
/**
 * Resolves block references and parameters, expands blocks inline, finds
 * disconnected nodes, computes the reading order and collects publish issues.
 * Pure: no I/O. The caller supplies every block version and source it needs.
 */
export function compileRoadmap(input: CompileInput): CompileResult
```

Steps:

1. Parse and validate the document with Zod.
2. For each block node, load the block's current published version and bind parameters using the order in 5.4. Expand the inner graph. Inner node ids become `${refNodeId}/${innerId}`, so one block used twice has distinct ids.
3. Rewire the edges around the expanded group.
4. Check that every `typeKey` and `connectorKey` exists in the registry and is not deprecated.
5. Compute reachability from `rootNodeId` over all edges, ignoring direction. Nodes that are unreachable and not marked `anytime` go into `heldBack`. They are not in the published output, as the first RFC requires.
6. Compute `route`: the node ids in reading order along route-kind edges. Screen readers and the no-JS fallback use it.
7. Return `{ graph, issues }`.

Compiled output:

```ts
type CompiledGraph = {
  roadmapId: string
  versionId: string
  compileRev: number
  stages: { id: string; label: string }[]
  nodes: CompiledNode[]
  edges: CompiledEdge[]
  route: string[]
  heldBack: string[]
}
```

`CompiledGraph` has no styles. The registry is fetched separately and cached, so a registry change affects every roadmap immediately without recompiling, and a legend preview before saving stays cheap.

When a block is published, the API recompiles every roadmap in `block_usage` that has a published version. Publishing a block is refused if a dependent would fail to compile, for example because a new required parameter has no value. This is the impact check. At this scale the recompile runs synchronously in the same request.

### 5.7 The registry

One table for the site-wide registry.

| Column | Notes |
| --- | --- |
| `kind` | `node`, `connector` or `status` |
| `key` | Stable, locked after creation |
| `spec` | JSONB, validated by a Zod schema per kind. Shape, fill, border, radius, text color, weight, icon, meaning |
| `state` | `active` or `deprecated` |

The Zod schema enforces the fixed property set, contrast of at least 4.5 to 1 and "has an icon or a distinct shape". A type used by any node cannot be deleted. Statuses are seeded now and used in v2.

Icons: Lucide only in v1. The `spec.icon` field stores `{ library: 'lucide', name }` so another library can be added later without a migration. The renderer bundles the icon paths it needs.

### 5.8 PostgreSQL schema

Core tables. Identity columns and timestamps are abbreviated.

```sql
CREATE TABLE app_user (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext UNIQUE NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('editor', 'user')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE session (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE registry_entry (
  kind text NOT NULL CHECK (kind IN ('node', 'connector', 'status')),
  key text NOT NULL,
  spec jsonb NOT NULL,
  state text NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'deprecated')),
  PRIMARY KEY (kind, key)
);

CREATE TABLE source (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  url text NOT NULL,
  last_checked_on date,
  link_status text NOT NULL DEFAULT 'unknown'
);

CREATE TABLE roadmap (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  program text NOT NULL,
  degree text NOT NULL,
  context jsonb NOT NULL DEFAULT '{}',
  published_version_id uuid,
  created_by uuid REFERENCES app_user(id)
);

CREATE TABLE roadmap_version (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  roadmap_id uuid NOT NULL REFERENCES roadmap(id) ON DELETE CASCADE,
  number int NOT NULL,
  state text NOT NULL CHECK (state IN ('draft', 'published', 'archived')),
  rev int NOT NULL DEFAULT 0,
  doc jsonb NOT NULL,
  label text,
  created_by uuid REFERENCES app_user(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (roadmap_id, number)
);
CREATE UNIQUE INDEX one_draft_per_roadmap ON roadmap_version (roadmap_id) WHERE state = 'draft';

CREATE TABLE roadmap_published (
  roadmap_id uuid PRIMARY KEY REFERENCES roadmap(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES roadmap_version(id),
  compile_rev int NOT NULL,
  graph jsonb NOT NULL,
  compiled_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE block (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  state text NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'archived'))
);

CREATE TABLE block_version (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  block_id uuid NOT NULL REFERENCES block(id),
  number int NOT NULL,
  state text NOT NULL CHECK (state IN ('draft', 'published', 'archived')),
  rev int NOT NULL DEFAULT 0,
  doc jsonb NOT NULL,
  entry_node_id text NOT NULL,
  exit_node_id text NOT NULL,
  params_schema jsonb NOT NULL DEFAULT '{}',
  UNIQUE (block_id, number)
);

CREATE TABLE block_usage (
  block_id uuid NOT NULL REFERENCES block(id),
  roadmap_version_id uuid NOT NULL REFERENCES roadmap_version(id) ON DELETE CASCADE,
  node_id text NOT NULL,
  PRIMARY KEY (roadmap_version_id, node_id)
);
CREATE INDEX block_usage_block ON block_usage (block_id);

CREATE TABLE roadmap_health (
  roadmap_id uuid NOT NULL REFERENCES roadmap(id) ON DELETE CASCADE,
  kind text NOT NULL,
  detail jsonb NOT NULL,
  detected_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (roadmap_id, kind, detail)
);

CREATE TABLE report (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  roadmap_id uuid NOT NULL REFERENCES roadmap(id),
  node_id text NOT NULL,
  reason text NOT NULL,
  state text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);
```

Trade-off accepted: node ids inside JSONB have no foreign keys. `report.node_id`, `block_usage.node_id` and edge endpoints are checked by the app and by the publish check. Fixed ids (ULIDs) make this workable, and a report whose node later disappears is shown as "node removed".

`block_usage` is rewritten in the same transaction as every draft save, so the "who uses this block" list is always current.

### 5.9 Versions, autosave and concurrency

- One draft per roadmap, enforced by the partial unique index. Publishing turns the draft into `published`, archives the previous published version, creates a new draft copy lazily on the next edit, writes `roadmap_published` and fires the revalidate webhook, all in one transaction (the webhook fires after commit).
- `saveDraft(roadmapId, doc, baseRev)` succeeds only if `baseRev` equals the stored `rev`. Otherwise the client gets a conflict and offers reload or overwrite. Few editors work at once, so this is enough. Real-time collaboration (Yjs) is out of scope.
- Autosave debounces at about two seconds. Documents are small, so each save writes the whole document.
- Restore copies an old version's document into a new draft, as the first RFC requires.
- Undo and redo are client-side command history in the editor. They are not stored.

### 5.10 Deleting a block that is in use

Follows the first RFC's section 9.2. The implementation:

1. `blockUsage(blockId)` lists every roadmap and node that uses it, drafts and published.
2. `deleteBlock(blockId, resolutions)` needs one resolution per roadmap: `detach`, `remove_reconnect` or `replace(blockId)`.
3. In one transaction the API rewrites each roadmap's draft with the resolution (detach expands inline with new ids, remove and reconnect adds an edge from each predecessor to each successor, replace swaps the id and validates parameters against the new block's schema), then sets the block to `archived`.
4. An archived block still compiles into already published roadmaps, so users keep seeing it until each roadmap republishes. The block row is hard-deleted only when `block_usage` is empty.
5. A draft that still references an archived block fails the publish check with `Linked node source removed`.
6. "Owners are told" is an in-app Needs attention flag in the MVP. Email is deferred.

### 5.11 Roadmap health

`roadmap_health` rows are written on save and on compile. Triggers in the MVP:

| Trigger | When computed |
| --- | --- |
| Disconnected nodes | Every draft save (a light client-side check also runs in the editor) |
| Linked node source removed | Block archived or changed |
| Unresolved parameter, missing or deprecated type | Compile |
| Verification overdue | Query time, from `checkedOn` and a setting (open question 1 in the first RFC) |
| Broken official link | Not in the MVP |
| Open user reports | Not in the MVP |

## 6. Rules and conditions

Short answers to your questions:

- **Do we handle rules?** In v1, no. A condition is a short typed label (`conditionText`, for example "If GPA under 3.5") shown in the Condition pill. Nothing evaluates it. The RFC already says an admin types it by hand.
- **What forms a rule?** Three separate things: a vocabulary of user attributes, an expression over those attributes, and an effect on a node.
- **Where do values come from?** From properties of the user, as you said. GPA is one. They are asked in onboarding and stored on the profile (v2).
- **Are rules queriable?** Not in SQL, and they do not need to be. A roadmap has dozens of nodes, so the shared package evaluates rules in memory against the compiled graph and a profile. What we do want to query is "which nodes use attribute X", so that changing an attribute shows what it affects. A derived index table gives that. It is not built in the MVP.

### 6.1 Reserved v2 design

**Attribute registry**, managed like node types. Each attribute: `key`, `label`, `type` (`number`, `boolean`, `enum`, `date`), `range` or `options`, `unit`, and the onboarding question that fills it.

| Key | Type | Notes |
| --- | --- | --- |
| `gpa_weighted` | number 0 to 5 | Scale is part of the definition, so "3.5" is unambiguous |
| `is_international` | boolean | |
| `degree_level` | enum | `bachelor`, `master`, `phd` |
| `entry_term` | enum | |

**Expression**, a small typed tree, not a text language:

```ts
type Operand =
  | { kind: 'attr'; key: string }
  | { kind: 'param'; key: string }
  | { kind: 'value'; value: string | number | boolean }

type RuleExpr =
  | { op: 'and' | 'or'; args: RuleExpr[] }
  | { op: 'not'; arg: RuleExpr }
  | { op: 'eq' | 'neq' | 'lt' | 'lte' | 'gt' | 'gte'; left: Operand; right: Operand }
  | { op: 'in'; left: Operand; right: Operand[] }
```

Weighted GPA below 3.5 is `{ op: 'lt', left: { kind: 'attr', key: 'gpa_weighted' }, right: { kind: 'value', value: 3.5 } }`. An international student check is `{ op: 'eq', left: { kind: 'attr', key: 'is_international' }, right: { kind: 'value', value: true } }`.

Design choices:

- Authored in a form builder (attribute select, operator select filtered by the attribute's type, value input), not typed. The builder cannot produce an ill-typed rule, and the label ("If weighted GPA is below 3.5") is generated from the tree, so the pill text and the rule can never disagree.
- `param` operands connect rules to blocks. A shared admission block can say `gpa_weighted >= {{minGpa}}`, and Computer Science binds 3.5 while Physics binds 3.0. The compiler resolves the parameter before evaluation.
- Evaluation returns `applies`, `not_applies` or `unknown`. A missing attribute gives `unknown`, and `unknown` is shown. A step is never hidden because we do not know something. This keeps the first RFC's "never guesses" principle.
- The effect matches the first RFC: nothing is faded or locked. In v2 a user toggle hides steps whose rule evaluates to `not_applies`, and the drawer's Does this apply to me check shows the result and why.
- The evaluator lives in `graph-core` and runs on server and client with identical results. A custom evaluator is under 100 lines. JSON Logic and CEL are heavier than needed, and neither can be checked against our attribute types.

`NodeContent.rule` already exists in the schema (section 5.3), so adding rules later is a feature, not a migration.

## 7. Authoring canvas

### 7.1 Library choice

| Option | Verdict |
| --- | --- |
| React Flow (`@xyflow/react`) | **Chosen.** Built for node graphs: custom nodes, handles, connect, snap grid, parent containers, multi-select, minimap, controls. MIT. |
| tldraw | Best Figma-like whiteboard feel and SVG export, but its production license needs a key or paid plan, and it is shape-oriented, not graph-oriented. |
| Konva or Fabric | Canvas-based, so no native SVG. Hit testing and text need extra work. |
| JointJS | SVG-native but the advanced editing parts are commercial. |
| Excalidraw | Hand-drawn style and no graph semantics. |

React Flow nodes are HTML, so it cannot give you a faithful SVG export on its own. The fix is the shared renderer below.

### 7.2 One renderer for three jobs

`graph-core` exports pure SVG pieces:

```ts
/**
 * Renders one node as an SVG fragment from its registry spec and resolved content.
 */
export function NodeShape(props: NodeShapeProps): ReactElement

/**
 * Renders a complete roadmap as a standalone SVG string with no external CSS.
 */
export function renderRoadmapSvg(graph: CompiledGraph, registry: Registry, opts?: RenderOptions): string
```

- **Public page:** the server renders `renderRoadmapSvg` output into the HTML. The graph is visible without JavaScript and is indexable. A small client script adds pan, zoom and click-to-open-drawer.
- **Editor:** each React Flow custom node renders `NodeShape` inside its wrapper, so what the editor draws is what readers see.
- **Export:** the same function produces a standalone SVG file. Styles are inlined and Lucide paths are embedded. Text uses IBM Plex Sans. The exported file embeds a subset of the font as base64, or converts text to paths with `opentype.js` if file portability matters more than editable text.

Edges use orthogonal routes with rounded bends. React Flow's `getSmoothStepPath` comes from `@xyflow/system`, which has no browser dependency, so the server renderer and the editor draw identical paths.

Node width and height are measured in the editor and stored in the document (`w`, `h`). The server never has to measure text.

### 7.3 Editor features for the MVP

| Feature | Notes |
| --- | --- |
| Palette | Drag registry node types onto the canvas. Block library tab for linking blocks. |
| Connect | Drag between handles. Connector type chosen from the registry. |
| Inspector | Type, title and all step fields. A step details drawer holds the long fields. |
| Containers | Group into alternatives box or sub-roadmap group via `parentId`. |
| Snap to grid | Built into React Flow. Positions are stored. |
| Layout menu | **Snap to grid**, **Close gaps** (collapse empty grid rows and columns after a delete) and **Tidy up** (per-stage column layout using dagre). |
| Delete | Deleting a route node reconnects its neighbors, per the first RFC. |
| Health overlay | Not on the route markers, linked-node markers and Source removed warnings, shown in the editor only. |
| History | Undo and redo from a command stack (zustand with immer patches). |
| Preview | Renders the compiled output through the public renderer. |
| Export | Download SVG. |

Not in the MVP: multi-user cursors, align and distribute tools, comments on the canvas.

## 8. Public pages and admin code exposure

You asked whether SSR lets you avoid exposing the admin client code. Short answer: partly, and the protection that matters is elsewhere.

- Anything that runs in the browser can be downloaded. The editor canvas has to run in the browser, so its JavaScript is reachable by someone who knows the chunk URL.
- What you can do: gate `/admin` with middleware so unauthenticated visitors never get the HTML, and load the editor with `next/dynamic` inside the admin layout only, so it is not in any public bundle. The chunks live at predictable `/_next/static/` paths, so treat them as public-but-undiscoverable, not secret.
- The editor is UI code. It holds no secrets and no privileged logic. Publishing, compiling, authorization and registry validation run only in the API.
- The real control is API authorization. Every admin query and mutation requires the `editor` scope (Pothos scope-auth). Hiding the client code adds nothing if the API is sound, and nothing helps if it is not.
- SSR does help with data. Admin pages fetch lists in server components, so those GraphQL operations run server-to-server with the session cookie forwarded, and the data does not need client-side fetching code.

Public rendering uses ISR with on-demand revalidation by tag (`roadmap:<slug>`, `registry`). Publishing a roadmap, publishing a block or changing the registry calls `POST /api/revalidate` on the web app with a shared secret.

## 9. GraphQL API

Code-first with Pothos. The SDL is printed with `printSchema(lexicographicSortSchema(schema))` to `apps/api/schema.graphql` and committed. Web codegen reads that file, so codegen never needs a running server.

```graphql
type Query {
  programs: [Program!]!
  roadmap(slug: String!): PublishedRoadmap
  registry: Registry!
  adminRoadmaps(needsAttention: Boolean): [AdminRoadmap!]!
  draft(roadmapId: ID!): Draft!
  versions(roadmapId: ID!): [VersionSummary!]!
  blocks: [Block!]!
  blockUsage(blockId: ID!): [BlockUsage!]!
  sources: [Source!]!
}

type Mutation {
  signIn(email: String!, password: String!): Viewer!
  signOut: Boolean!
  createRoadmap(input: CreateRoadmapInput!): AdminRoadmap!
  saveDraft(roadmapId: ID!, doc: JSON!, baseRev: Int!): SaveDraftResult!
  publishRoadmap(roadmapId: ID!, confirmHeldBack: Boolean): PublishResult!
  restoreVersion(versionId: ID!): Draft!
  upsertRegistryEntry(input: RegistryEntryInput!): RegistryEntry!
  deprecateRegistryEntry(kind: String!, key: String!): RegistryEntry!
  saveBlockDraft(blockId: ID!, doc: JSON!, paramsSchema: JSON!, baseRev: Int!): SaveDraftResult!
  publishBlock(blockId: ID!): PublishResult!
  deleteBlock(blockId: ID!, resolutions: [BlockResolutionInput!]!): DeleteBlockResult!
  upsertSource(input: SourceInput!): Source!
}
```

- `doc` is a `JSON` scalar. Resolvers parse it with the `graph-core` Zod schema and return field-level errors. This is why the document is validated in one place and not in GraphQL types.
- `PublishResult` is a union of `Published` and `PublishBlocked`, and `PublishBlocked` carries the checklist items. The publish check is a function in `graph-core`, so the editor can run the same checks live.
- `roadmap(slug)` is the only public graph query. It returns the compiled graph and nothing from drafts.
- Guards: `graphql-armor` for depth and cost limits, Yoga's CSRF prevention plugin, `@fastify/rate-limit` on `signIn`. Introspection stays on. The public read API is not secret.
- Authorization: Pothos scope-auth. Scopes: `public`, `editor`. Every `admin*`, draft, block, registry and source operation requires `editor`.

## 10. Authentication (MVP)

- Editors only. Accounts are created with a CLI command (`pnpm --filter api user:create`) and a seed script, so no sign-up form, email, or password reset exists yet. This removes the need for SES or any mail service.
- Passwords hashed with argon2id. Sessions are random ids stored in `session`, delivered as an `HttpOnly; Secure; SameSite=Lax` cookie.
- Because Next.js proxies GraphQL, the cookie belongs to the Vercel origin. The Next.js middleware checks for the cookie on `/admin/*` as a convenience redirect, and the API remains the real check.
- When public sign-up is added (v1 later), the `role` column already separates `user` from `editor`. Email delivery will then need SES (sandbox limits apply) or Resend.

## 11. Local development with Docker

Goal: `docker compose up` gives a working stack, and `pnpm dev` outside Docker also works against the containerized database.

```yaml
services:
  db:
    image: postgres:18
    environment:
      POSTGRES_USER: ecm
      POSTGRES_PASSWORD: ecm
      POSTGRES_DB: ecm
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ecm"]
      interval: 5s
      retries: 10

  migrate:
    build: { context: ., target: dev, dockerfile: apps/api/Dockerfile }
    command: pnpm --filter api drizzle-kit migrate
    environment: &apienv
      DATABASE_URL: postgresql://ecm:ecm@db:5432/ecm
      SESSION_SECRET: dev-only-secret
      WEB_ORIGIN: http://localhost:3000
      REVALIDATE_URL: http://web:3000/api/revalidate
      REVALIDATE_SECRET: dev-only-secret
    depends_on: { db: { condition: service_healthy } }

  api:
    build: { context: ., target: dev, dockerfile: apps/api/Dockerfile }
    command: pnpm --filter api dev
    environment: *apienv
    ports: ["4000:4000"]
    volumes: [".:/app", "node_modules:/app/node_modules"]
    depends_on: { migrate: { condition: service_completed_successfully } }
    profiles: ["full"]

  web:
    build: { context: ., target: dev, dockerfile: apps/web/Dockerfile }
    command: pnpm --filter web dev
    environment:
      API_URL: http://api:4000/graphql
      REVALIDATE_SECRET: dev-only-secret
    ports: ["3000:3000"]
    volumes: [".:/app", "node_modules:/app/node_modules"]
    depends_on: [api]
    profiles: ["full"]

volumes:
  pgdata:
  node_modules:
```

Notes:

- `docker compose up db` is the everyday command while running API and web with `pnpm dev` on the host, which is faster on macOS than bind mounts. `docker compose --profile full up` runs everything in containers.
- Postgres 18 images keep data under `/var/lib/postgresql`, not `/var/lib/postgresql/data`. The volume path above reflects that.
- The `node_modules` named volume keeps the Linux install separate from the macOS one.
- `.env.example` lists every variable. Real secrets never enter the repo.
- Both Dockerfiles are multi-stage: a `dev` target for compose and a `prod` target for deployment (`pnpm deploy` to prune, node 22 alpine, non-root user). Only the API's `prod` target ships to AWS. The web app deploys through Vercel.
- Seed: `pnpm --filter api db:seed` creates the default registry (the node types from the first RFC's table), one editor, and one sample roadmap fixture used by tests and the renderer spike.

## 12. Deployment on AWS with Terraform

### 12.1 Option comparison (backend plus database)

Prices are approximate on-demand figures for us-east-1 and need a check in the AWS calculator and against your credit terms.

| Option | Monthly cost | Verdict |
| --- | --- | --- |
| **One EC2 `t4g.small` (2 GB, arm64), Docker Compose with API, Postgres and Caddy** | about $12 instance, $3.65 public IPv4, $2 EBS, so about $18 | **Chosen.** Cheapest sane setup. Fine for a demo. |
| Same on `t4g.micro` (1 GB) | about $11 | Tight with Postgres and Node together. Possible if traffic is near zero. |
| Lightsail 1 to 2 GB bundle | about $7 to $12 flat | Simpler, similar cost. Less transferable skills and fewer Terraform conveniences. |
| Lambda with RDS | RDS `db.t4g.micro` about $13 plus storage plus IPv4, plus RDS Proxy for connections | Costs more and has cold starts. Not cheaper. |
| ECS Fargate with RDS | Fargate task and RDS, plus load balancer about $16 | Most robust and most expensive. |
| App Runner with RDS | Similar to Fargate without the load balancer | More than EC2 and still needs a database. |

Hard rule for any of these: **no NAT Gateway** (about $32 a month) and **no load balancer**. The instance sits in a public subnet of the default VPC with a locked-down security group.

### 12.2 What Terraform creates

| Resource | Notes |
| --- | --- |
| Default VPC and subnet via data sources | No custom networking to maintain |
| Security group | Inbound 80 and 443 only. No port 22. Access through SSM Session Manager |
| EC2 instance (`t4g.small`, Amazon Linux 2023 arm64) | AMI resolved from the public SSM parameter. `user_data` installs Docker and starts Compose |
| Elastic IP | Stable address for DNS |
| EBS data volume (gp3, 20 GB) | Separate from the root disk, mounted at the Postgres data path, `prevent_destroy = true` |
| IAM instance profile | SSM core, ECR pull, write to the backup bucket, read its own SSM parameters |
| ECR repository | Lifecycle policy keeps the last five images |
| S3 backup bucket | Lifecycle expires objects after 14 days, public access blocked |
| SSM Parameter Store (SecureString) | Secrets such as the database password and session secret. Free standard tier, unlike Secrets Manager at $0.40 a secret |
| AWS Budgets alarm | Emails you at a monthly threshold. The first two budgets are free |
| GitHub OIDC role | Lets GitHub Actions push to ECR and run an SSM command, with no long-lived keys |
| Optional Route 53 record | Only if you move DNS to AWS (a hosted zone is $0.50 a month). Off by default |

State lives in an S3 bucket created by `infra/bootstrap`, with native lockfile locking (`use_lockfile = true`, Terraform 1.10 or later), so no DynamoDB table is needed.

Layout: `infra/modules/api_host` holds the reusable module. `infra/envs/demo` sets variables and the backend. A future `prod` env reuses the module.

### 12.3 Runtime on the box

Compose on the instance runs `caddy`, `api`, `db` and a `backup` sidecar:

- **Caddy** terminates TLS with automatic Let's Encrypt certificates and reverse proxies to `api:4000`. Only Caddy publishes ports.
- **db** is `postgres:18` with the EBS volume mounted, bound to the internal Docker network only (no public 5432).
- **migrate** runs `drizzle-kit migrate` as a one-shot step before the new API starts.
- **backup** runs `pg_dump` nightly to S3. EBS snapshots through Data Lifecycle Manager are an optional extra. Durability is demo-grade: one box, one disk. Do not store anything you cannot recreate from the seed and the backups.

### 12.4 Domain and TLS

- With a subdomain of your personal domain (recommended): create an `A` record `api-ecm.yourdomain.com` pointing to the Elastic IP at your current DNS provider. Terraform outputs the IP. Caddy then gets a certificate on first request. No Route 53 needed.
- With no domain at all: use `<ip-with-dashes>.sslip.io` as the Caddy site name. Let's Encrypt issues certificates for it, but it relies on a third-party service and shared rate limits. Acceptable for a throwaway demo.
- Because Next.js proxies GraphQL, the Vercel app can stay on its free `*.vercel.app` URL, and only the API needs a hostname.

### 12.5 Deploy flow

1. `terraform apply` for infra (manual, from your machine).
2. GitHub Actions on push to `main`: build the API image for `linux/arm64`, push to ECR, send an SSM Run Command to the instance that runs `docker compose pull && docker compose up -d`. No SSH.
3. Vercel deploys the web app from the same repo on push. Environment variables: `API_URL` (the Caddy hostname), `REVALIDATE_SECRET`. These can be managed in the Vercel UI. The Vercel Terraform provider exists if you want them in code later, but it is not worth it for the MVP.

### 12.6 Vercel versus Amplify

Amplify Hosting does support Next.js SSR, billed by build minutes, served GB and SSR requests, so it fits within your AWS credits. Vercel Hobby is free, has the most complete Next.js support (ISR, revalidation tags, middleware) and zero setup. Hobby is for non-commercial use, which fits a student project. Recommendation: **Vercel Hobby**. If you outgrow it or want one bill, Amplify is the fallback, and the app code does not change.

## 13. Build order

1. **Repo and Docker.** Monorepo, compose with `db`, Drizzle migrations, seed, CI that runs lint, typecheck and tests.
2. **`graph-core` first.** Zod schemas, `compileRoadmap`, publish check, `renderRoadmapSvg`, with the fixture roadmap and snapshot tests. This is the spike the first RFC's next steps call for.
3. **API.** Auth, registry, roadmap and version CRUD, publish with compile, printed schema, codegen.
4. **Public site.** Home, program browse, roadmap page with SSR SVG, drawer, legend, ISR and revalidation.
5. **Editor.** Canvas, palette, inspector, step drawer, autosave, layout menu, preview, history, export.
6. **Blocks.** Block editor mode, parameters, link dialog, usage list, deletion rules, impact check.
7. **Admin lists and health.** Roadmap list with Needs attention, node type registry editor with live preview.
8. **Deploy.** Terraform, first apply, DNS record, GitHub Actions, Vercel project, backup test and restore drill.

Steps 3 and 4 can run in parallel with 5 once step 2 exists.

## 14. Risks

- **Renderer parity.** The editor, the public page and the export must look the same. A shared `NodeShape` and snapshot tests of the fixture roadmap keep it honest.
- **Blocks add real complexity.** Parameters, expansion, rewiring and deletion are the riskiest logic. They live in a pure package with heavy unit tests, and the MVP links whole blocks only, as the first RFC proposes.
- **Single box.** One failure or a bad disk means downtime or data loss up to the last backup. Acceptable for a demo, documented as such, and the Terraform module makes rebuilding quick.
- **Registry blast radius.** A registry change affects every roadmap at once. The legend preview before saving and the deprecate-only rule limit it.
- **Whole-document saves.** Fine now. If documents grow past a few hundred KB, move to patch saves.
- **Vercel Hobby limits.** Bandwidth and function caps are plenty for a demo. ISR keeps function use low.
- **Public IPv4 charge.** AWS charges for every public IPv4 address, so the Elastic IP costs money even when attached.

## 15. Open questions

1. Is the MVP cut in section 1.1 right, in particular cutting public sign-up and report a problem?
2. ~~Do synced blocks follow the latest published block version, or should roadmaps pin one?~~ Decided: they follow the latest published version. See section 5.4a.
3. In v2, is progress on a shared block's node shared across roadmaps (done once, done everywhere), or per roadmap? Compiled ids are currently namespaced per use (`ref/inner`). Sharing would key progress on the inner id instead.
5. Postgres on the same EC2 box (proposed, cheapest) or RDS (about $13 a month more, with managed backups and patching)?
6. Which subdomain, and do you want Terraform to manage DNS (Route 53) or just output the IP?
7. Do we need a source of truth for `checkedOn` on both nodes and sources, or only on sources?

## 16. Not yet checked against Figma

This document was written from the first RFC. I did not re-read the hi-fi frames. Before building, confirm against Figma, which wins on any conflict:

- The editor screen layout (palette, inspector, toolbar, layout menu) and the step details fields.
- Whether the block library and link dialog ask for parameters, and how the Source removed state looks.
- The registry editor controls and the legend.
- Node dimensions and the exact connector styles for the renderer.

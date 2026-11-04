# RFC: Structured conditions and shared node content

Status: Phase 1 (conditions) implemented. Phase 2 (linked items from buckets) partly implemented, see 4.5.
Date: Nov 4, 2026

## 1. Summary

Two problems came out of building the CSE first-year roadmap:

1. **Who a step is for is typed text.** About ten steps carry `requirement: 'some'` and a hand-typed "Domestic students" or "International students". Nothing links one such step to another, the sidebar badge says "Some applicants only" without saying who, and every `recommended` step says "Required".
2. **Shared blocks share too much.** A block is a whole sub-graph (content, connectors and layout) expanded in place. Steps that belong to the same idea cannot sit in different places on the map, and a single step cannot be shared.

This RFC proposes:

- **Phase 1.** Replace `requirement`, `appliesTo` and the typed condition with a structured `condition`, plus a free-text note for what a condition cannot say.
- **Phase 2.** Share a step's **content** (title, details, links, deadline kind) between roadmaps, and keep placement, connectors, type and condition in the roadmap.

Out of scope: viewer filtering and personalization (there is no login yet). Readers see every step, with the condition shown on it.

## 2. Decisions

| Question | Decision |
| --- | --- |
| What is shared | Items from a bucket: steps, groups and connectors, linked one to one. Any field can be overridden; a field that is not overridden follows the master. |
| Leaving a share | A **detach** action removes the link and keeps the values. |
| Chains | An instance can be a master, up to 4 levels. |
| Transfer and re-entry applicants | Separate roadmaps (`degree_level` already separates them), not a condition inside one roadmap. |
| Where the condition facets live | Globally, one list for every roadmap. |
| Cloning a roadmap | Linked steps stay linked to their masters. |
| Several answers for one question | Allowed. `residency is [domestic, international]`. |
| "If not" | Allowed. `residency isNot [international]`. |
| Layout when shared content changes | Hybrid: compile applies a local fix; the editor shows it and the author can keep it (section 5.3). |

## 3. Phase 1: conditions (implemented)

### 3.1 Model

`packages/graph-core/src/conditions.ts`.

```
condition: { facet: string, op: 'is' | 'isNot', values: string[] }[]
conditionText?: string   // the author's own note, up to 80 characters
```

- Clauses are joined with AND. The values in one clause are joined with OR. An empty list means everyone.
- `FACETS` is the one list of questions: `residency` with `domestic` and `international`. The editor, the generated words and any later personalization all read it. Adding a question later is one entry.
- `requirement` and `appliesTo` are removed. How strongly a step is wanted is already said by its node type (mandatory, recommended, optional), so the sidebar no longer repeats it.
- `conditionText` stays for conditions a facet cannot express, such as "If you have AP credit". It is not for audiences any more.

### 3.2 Words readers see

Generated, never typed twice:

| Condition | Words |
| --- | --- |
| `residency is [international]` | International students only |
| `residency is [domestic, international]` | Domestic or international students |
| `residency isNot [international]` | Not for international students |
| none | Everyone |

- The **step pill** shows the words, then the note, separated by a dot (`conditionPill`).
- The **drawer badge** shows the words, or "Everyone". The note appears under it.
- The compiled node carries `condition` (data), `audience` (words) and `note` (the author's text), so a future personalization can use the data directly.

### 3.3 Editor

The Inspector's "Who needs this step?" has, for each question, a select (Everyone, Only these, Everyone except these) and a checkbox per answer. A line shows the words readers will see. "Other condition (optional)" is the note.

### 3.4 Migration

- `NodeContent` reads the old fields on parse (`upgradeLegacyCondition`), so old documents keep loading. "Domestic students" and "International students" become a residency clause and their text is dropped. Other `appliesTo` text that is not an audience is kept at the start of the step's details as "Who this is for". A typed condition that is not an audience stays as the note.
- `apps/api/src/migrate-conditions.ts` rewrites every saved roadmap and block version and compiles the published graphs again. Dry run by default; `--apply` writes. It has been applied to the development database.
- The seed kit still accepts `appliesTo` and runs it through the same upgrade.

## 4. Phase 2: linked items from buckets (replaces shared blocks)

Status: engine, storage, compile, the bucket editor and the import and override screens are written on `feat/linked-items`. The screens have not been tried in a browser. The shared blocks of the first attempt were removed from the data and the code (Nov 4, 2026).

### 4.1 Why not blocks

A block was one whole sub-graph placed as a unit. Its steps could not sit in different places, a single step could not be shared, and nothing could be changed locally without detaching.

### 4.2 Model: masters and instances, like a component library

- A **bucket** is a document of reusable things on one page: steps, groups, routed notes. Its layout does not matter, like a Figma library page. Roadmaps follow its newest published version.
- An **item** is what a roadmap imports: a step, a group with its steps, or a connected selection. It is listed in the bucket's `items` with a name and a root. Its members are the root, the steps inside it, and the connectors between them (or an explicit `memberIds`).
- Importing creates one ordinary step in the roadmap for every member, each with `ref: { bucketId, nodeId, anchorId }`, and one connector for every connector between members, with `ref: { bucketId, edgeId }`. A→B imports both steps and the connector.
- A step or connector holds a full copy of its values and a list `overrides` of the fields that are its own. Every other field is read from the master each time the roadmap is compiled (`resolveRefs`). A listed field wins even when it is empty, so "no deadline" or "everyone" can be a real override. This is the "own value first, otherwise the parent's" rule; the list makes "empty on purpose" different from "not set", and keeps the stored document usable by every part of the app that already reads full steps.
- Inheritable step fields: title, details, links, checkedOn, condition, deadline, conditionText, typeKey, anytime, autoFit, startLine, endLine, titlePos, x, y, w, h. Connector fields: connectorKey, sourceHandle, targetHandle, via, viaAuto. A step's id, parent and stage always belong to the roadmap.
- A master may itself be an instance. Up to 4 levels are followed; a loop or a deeper chain is reported (`ref_cycle`, `ref_too_deep`).
- A master that is gone is reported (`ref_missing`) and the instance keeps its last values.

### 4.3 Layout

- The anchor (the item's root) always has its own x and y: placing it moves the whole item.
- The other members take their offset from the anchor in the master, so the item keeps its arrangement wherever it is put. Connector bend points move with it.
- Layout is not locked. Overriding `x`, `y`, `w` or `h` on a step makes that field its own. The editor does this for the whole item when the author moves one of its steps, after copying the current positions, so an item is never half master and half local.
- New members of the master appear in imported items. A member the author deleted is listed in the document's `hiddenRefs` and stays gone.
- The size rules in section 5 still apply when shared text changes the size of a step.

### 4.4 Deadlines

A master stores a deadline *type* (priority, regular, ...). Each roadmap resolves it from its own term and degree level, so the same item shows a different date in each roadmap. Overriding sets another type or a fixed date, or "none".

### 4.5 Built and not built

| Piece | State |
| --- | --- |
| Document fields (`ref`, `overrides`, `items`, `hiddenRefs`), `resolveRefs`, compile | Done, with tests (`pnpm --filter @ecm/api test`) |
| Editing helpers: import an item, track overrides, reset a field, detach, own layout, hide a member, item from selection | Done, with tests |
| `bucket` and `bucket_version` tables, loader, create, save, publish, rename, archive; publishing recompiles linking roadmaps | Done and checked on a scratch database. Migration `0008_buckets.sql` is **not applied** to the main database |
| Buckets list and bucket editor (`/admin/buckets`), item panel | Built, type-checked, not tried in a browser |
| Roadmap editor: import list, linked badge, reset and detach, overrides tracked as you edit, removed members stay removed | Built, type-checked, not tried in a browser |
| Draft preview reads buckets | Built |
| Overrides on connectors in the inspector; viewing which connector fields are own | Not built (connector overrides are tracked and saved) |
| Layout sync notice and edit warnings (section 5) | Not built |
| Remove block code and screens (`/admin/blocks`, shared block palette, `blocks` API, block-based sample roadmaps in the seed) | Done. Migration `0009_drop_blocks.sql` drops the two empty block tables; apply it once the running app is on this code |

## 5. Layout when shared content changes

### 5.1 Rules

1. Stored positions never change. Only size is derived.
2. A shared step keeps its stored **width**; its **height** follows the wrapped title.
3. A resize keeps the step's top edge and horizontal centre, so connectors stay lined up.
4. If the new size overlaps something, a local fix runs on that step only: first grow the parent group (as tidy does), then push the colliding siblings along the flow by the least amount that clears them. Nothing else moves, and the whole roadmap is never re-arranged.
5. A step whose size was set by hand is pinned. Sync does not resize it; the editor warns when the text no longer fits.

### 5.2 Warning on edit

Saving a shared title shows "This changes the size of this step in N roadmaps" before it applies.

### 5.3 When the fix is applied (hybrid)

- **Publishing compiles with the fix**, so readers never see an overlap.
- **The editor shows the same adjustment** as a notice, "Layout adjusted after a shared content change", with a **Keep** button that saves it into the draft. Until then the stored draft is unchanged.

## 6. Rollout

1. **Phase 1, conditions**: done.
2. **Phase 2a, engine and storage**: done (section 4.5). Apply the migration when the demo is over.
3. **Phase 2b, authoring**: bucket editor, import an item, override badges and reset, detach.
4. **Phase 2c, layout sync**: the local fix, the editor notice and the edit warning (section 5).
5. **Duplicate finder**: a one-off script that lists steps with the same title and links across roadmaps and offers to move them into a bucket.
6. Remove the block code and screens.

## 7. Open questions

- Should facets stay in `graph-core` or move to the registry once an admin screen exists?
- Any inheritable field may be overridden. The editor must show which fields are overridden and offer "reset to shared".
- When a shared content version is archived, what do placements show? Probably the last published version, with a warning.

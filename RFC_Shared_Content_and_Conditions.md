# RFC: Structured conditions and shared node content

Status: Phase 1 (conditions) implemented. Phase 2 (shared content) is a proposal.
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
| What is shared | Content only. Position, parent, connectors, type and condition belong to the roadmap's placement of the step. |
| Leaving a share | A **detach** action turns a placed step into an ordinary inline step. |
| Transfer and re-entry applicants | Separate roadmaps (`degree_level` already separates them), not a condition inside one roadmap. |
| Where the condition facets live | Globally, one list for every roadmap. |
| Cloning a roadmap | Placed shared steps stay linked to their content. |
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

## 4. Phase 2: shared content (proposal)

### 4.1 Why not the current blocks

A block mixes three things: content (what a step says), structure (connectors, layout) and context (who it is for, where it sits). Only content should be the same everywhere. "Submit transcripts" has the same links in the freshman and transfer roadmaps but different neighbours.

### 4.2 Model

```
node_content (shared):  id, title, details, links, deadlineType, version/state
placement (per roadmap): { source: 'ref', contentId, x, y, w, h, parentId, typeKey, condition, conditionText }
```

- The compiler resolves a `ref` placement to an inline step before everything else, as `expandBlocks` does for blocks, so the renderer and the rest of the compiler are unchanged.
- A roadmap follows the newest published version of the content, as blocks do today.
- **Detach** replaces the placement with an inline step carrying a copy of the current content.
- The editor marks a shared step with a link icon, and shows "Used in N roadmaps" and an "Edit shared content" link.
- Blocks stay as an optional bundle: a saved arrangement of placements for stamping out a group. They stop being the way content is kept in sync.

### 4.3 What an edit can change on the canvas

| Shared field | Changes the step's size? |
| --- | --- |
| title | Yes (width and wrapping) |
| details, links | No (drawer only) |
| deadline kind | Slightly (footer chip) |

Type, condition and the note are per placement, so they never change from a sync. The layout question is therefore only about a title getting longer or shorter.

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

1. **Phase 1, conditions**: schema, compile, editor field, drawer, migration (done).
2. **Phase 2a, content store**: `node_content` table, `ref` placements, compile resolution, detach, "used in N" count.
3. **Phase 2b, layout sync**: derived height, the local fix, the editor notice and the edit warning.
4. **Duplicate finder**: a one-off script that lists steps with the same title and links across roadmaps and offers to turn them into shared content.

## 7. Open questions

- Should facets stay in `graph-core` or move to the registry once an admin screen exists?
- Should a placement be allowed to override a single shared field (for example a different title)? This RFC says no, to avoid half-synced steps; use detach.
- When a shared content version is archived, what do placements show? Probably the last published version, with a warning.

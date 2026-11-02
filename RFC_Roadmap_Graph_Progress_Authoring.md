# RFC: Roadmap graph, progress tracking and authoring for Edu Career Map

Status: Draft for team review
Date: Oct 31, 2026
Design: [Hi-fi Figma file](https://www.figma.com/design/PlO7BXGTs3y8JBUErRvahx)

## 1. Summary

This RFC proposes how Edu Career Map shows each roadmap as one connected graph, lets signed-in users track their own progress, and lets admins build and share roadmaps without engineering help. The design is drawn in high fidelity in the [Figma file](https://www.figma.com/design/PlO7BXGTs3y8JBUErRvahx). We want the team to agree on it before build.

The design includes every feature. We split the features into version one and version two so the team can plan the build. The first release focuses on authoring roadmaps and presenting them to everyone. Development builds what it can, and anything not built in version one stays in the design for later. Section 3 lists the split.

The proposals are:

- Show the whole roadmap to everyone as a graph with a route line, key steps, sub steps, groups and notes. Nothing is faded or locked.
- Keep node styles, statuses, connectors and the legend in one site-wide registry that admins maintain. A node stores only a type key.
- Let admins link nodes or whole sub-roadmaps from one roadmap into another, with a clear rule for what happens when a source node is deleted.
- Flag roadmaps that need attention on the admin roadmap list, for example when nodes are disconnected.
- Let signed-in users set each step to In progress, Done or Skipped from a hover menu, and add personalization. These are version two.

## 2. Background and goals

Edu Career Map is a student project for an HCI course. It guides applicants into LSU, from first interest to first semester, and the team also wants it to follow students out of campus into a career. It is not run by LSU.

Version one covers the BS in Computer Science for freshmen and the MS, online MS and PhD programs. Transfer students, the BS in Artificial Intelligence, other majors and other schools are out of scope. The idea is inspired by roadmap.sh.

Our formative survey shows applicants struggle most with keeping track of everything and not knowing what to do next. A roadmap with deadlines, official links and personal tracking answers both.

Goals:

- One ordered path that anyone can read at a glance, with optional and alternative steps easy to spot.
- Tracking that belongs to the user and never guesses.
- An admin workflow that scales to many programs without copying content.
- A visual system that stays consistent across every roadmap.

Non-goals for this RFC: transfer students, other schools, and a public API.

## 3. Release split

The design keeps every feature. Version one is authoring roadmaps and presenting them to everyone. Version two adds personalization and progress tracking. Development decides what it can build, and the design does not change when a feature moves between versions. Features marked v2 carry a small v2 tag in the Figma screens.

| Feature | Release |
| --- | --- |
| Public roadmap graph with key steps, sub steps, groups, notes and stage dividers | v1 |
| Legend derived from the registry | v1 |
| Step drawer with details, official links and Add to calendar | v1 |
| Search, program browse and home | v1 |
| Report a problem | v1 |
| Admin roadmap list with needs attention flags | v1 |
| Admin roadmap editor, step details, preview, history, reports, publish check | v1 |
| Node type, status and connector registry | v1 |
| Shared nodes, linking and the deletion rules | v1 |
| Disconnected nodes held back from users and shown to admins | v1 |
| Sign up, sign in and password reset | v1 |
| Deadlines calendar and deadline reminders | v1 |
| Dashboard widgets other than progress | v1 |
| Progress tracking with the hover menu and status marks | v2 |
| Progress numbers on the roadmap, dashboard and home | v2 |
| Personalization, including Make it yours, hide steps that do not apply and onboarding questions | v2 |
| Does this apply to me checks in the step drawer | v2 |

Sub steps and progress are an open design point for v2. See section 7.

## 4. Design assets

| Asset | Where | What is in it |
| --- | --- | --- |
| Hi-fi design and prototype | [Figma hi-fi file](https://www.figma.com/design/PlO7BXGTs3y8JBUErRvahx) | 00 Brand, 01 Screens, 02 Widgets, Components |
| Lo-fi wireframes | [Figma lo-fi file](https://www.figma.com/design/HVDdhOfjKgkH9tRfGVAYyC/Lo-Fi) | Auth, home, roadmap, widgets, dashboard, admin, flows |
| Design system | [Chakra UI Figma Kit v3](https://www.figma.com/design/tUcweTROddQsCQKfbqs4aq/Chakra-UI----Figma-Kit--v3---Community-) | Buttons, inputs, tabs, alerts, variables, shadows |
| Logo files | `logo/` folder in this repository | Mark and lockup, light and dark, as SVG with outlined text |

In the hi-fi file, 01 Screens has four sections: Authentication, Home and Search, Roadmap, and Dashboard and Profile. A fifth section, Admin and Authoring, holds the admin screens. 02 Widgets holds the dashboard widgets as components. Components holds the nav bar, footer, program card, roadmap node components and the legend.

## 5. Decisions already made

These were settled during design. This RFC treats them as fixed unless someone objects.

| Area | Decision |
| --- | --- |
| Name | Edu Career Map, written as three words. |
| Copy | Write LSU, not LSU Computer Science, because LSU has many degrees. Facts come only from official LSU pages, checked Oct 6, 2026. |
| Design system | Chakra UI Figma Kit v3 through the published library. Colors, text styles and shadows are bound to its variables. |
| Font | IBM Plex Sans. It is open, close to Inter in structure and holds up at small sizes. |
| Interface colors | Plain black, white and gray for everything except the roadmap graph. Backgrounds are white. |
| Graph colors | The graph may use color and varied shapes. Every color is paired with a shape or an icon so it works without color vision. |
| Errors | Red only for real errors, always with an icon and words. |
| Selection | A selected option has a solid dark fill with light text. Unselected options are white with a thin border. |
| Close controls | Drawers and panels use an icon-only X. A dialog whose footer already has Cancel or Done has no close button. |
| Logo | A black square with a stepped path ending in a dot, plus the wordmark in IBM Plex Sans SemiBold. Flat, two colors, outlined text. |
| Placeholder user | John Doe, initials JD, a Bachelor's applicant to Computer Science for Fall 2027. |
| Prototype | Clickable links live in the hi-fi file only. The lo-fi has none. |
| First release scope | Authoring roadmaps and presenting them to everyone. Personalization and progress tracking are version two. |
| Mock data | Dates, counts and health examples in the screens are mock, because the real values are dynamic. |
| Nav links | The current page does not need an active state. |

## 6. The roadmap graph

### 6.1 Principles

- The roadmap is a graph, not a fixed flow. Order is read along the route line. There are no step numbers.
- Everyone sees the whole roadmap. Nothing is faded, disabled or locked.
- Optional things are easy to spot because they have their own shape or icon and are grouped.
- Text on a node is rarely needed. The node type is told by shape, color and icon. Text appears only when it adds meaning, for example a condition such as If GPA under 3.5, and an admin types it by hand.
- Stages such as Explore, Prepare, Apply, After you apply and Enroll are vertical divider bars with a label. They are not nodes. Themed key steps such as Prepare documents hold their tasks as sub steps or a group.

### 6.2 Visual language

The look follows roadmap.sh: one thick blue route line with rounded right-angle bends, yellow key steps with a thick black border, dark checkpoints joined by dotted lines, and plain text notes.

| Kind | Shape | Color | Icon | Meaning |
| --- | --- | --- | --- | --- |
| Key step | Rounded box | Yellow, thick black border | None | A main step on the route |
| Sub step or checkpoint | Rounded box | Dark, white text | None | A task under a key step, joined by a dotted line |
| Optional | Rounded box, dashed border | Pale yellow | Dotted circle | Only some applicants need it |
| Do any time | Pill | White | Clock | Order is not strict |
| Recommended | Node with marker | Green | Star in a disc | The path we suggest |
| Alternative | Node with marker | Purple | Swap arrows in a disc | One of several ways to do a step |
| Condition | Small pill | White | If | A rule on the step, typed by an admin |
| Deadline | Chip | Black | Diamond | A date on a node |
| Stage divider | Vertical bar | Black | None | A new stage starts here |
| Callout | Boxed text | Light blue | Info | A note attached to a node |
| Sub-roadmap group | Container | Teal border | None | Shared nodes shown inside this roadmap |

Alternatives live together in one box as sub steps. The primary option has no marker and the alternatives carry the alternative marker. Example: Pay the $50 fee is a plain key step, and Get a fee waiver sits in the alternatives box under it.

Done and recommended must not share an icon. Recommended is a star. Done is a check in a solid disc.

### 6.3 Who sees what

In the first release everyone sees the same roadmap: the full graph, the legend and the step drawer. The graph has no per-user state.

## 7. Progress tracking (version two)

This section is deferred. It is kept here so the graph design leaves room for it.

Progress is set by the user. The system never infers it.

- A signed-in user hovers a step and sees a small menu: In progress, Done, Skip and Clear. The same choices exist as a status control in the step drawer.
- Marks are distinct and never rely on color alone.

| Status | Mark |
| --- | --- |
| Done | Check in a solid disc |
| In progress | Half-filled disc |
| Skipped | Dash in a gray ring, with a line through the label |
| Not started | No mark |

- Progress is shown as the user's own numbers, for example 6 done, 1 in progress and 1 skipped out of 20 steps, with a stacked bar. The same numbers appear in the roadmap left rail, the dashboard progress widget and the home Continue card.
- The total is the number of trackable steps in the roadmap. This is a count of nodes, not a measure of progress.
- Sub steps are the open design point. Large steps such as Prepare documents will be broken into sub steps, so tracking has to decide how a parent and its sub steps relate. Options for version two: track only the lowest level steps and show the parent as a rollup such as 2 of 4 done, or let the user mark a parent and cascade the choice to its sub steps. This RFC does not choose.
- Alternatives, recommended tips and shared sub-roadmaps need the same decision.
- Storage is one row per user and node with a status and an updated time. If a node is archived or removed, its rows are kept but hidden.
- Touch devices have no hover. The same menu opens on tap.

## 8. Authoring and admin workflow

Admins are a small group of editors. They reach the tools from a Roadmap authoring entry in the profile menu, shown to editors only.

| Screen | Purpose |
| --- | --- |
| Roadmaps list | All roadmaps with status and a needs attention indicator. New roadmap opens a dialog for program, degree and whether to start blank, copy or from a template. |
| Roadmap editor | Canvas with the graph, a node palette, an inspector for the selected node, a floating toolbar and a layout menu. |
| Step details | A drawer with all fields of a step. |
| Preview as user | The roadmap as a guest or a signed-in user sees it. |
| History | Drafts and versions, compare, restore a version as a new draft. |
| Reports inbox | Problems reported by users, with Open step in editor, Mark fixed and Dismiss. |
| Publish check | A checklist that must pass before a draft goes live. |
| Shared nodes | The library of reusable nodes and sub-roadmaps. |
| Node types | The site-wide registry. See section 10. |

Fields on a step: title, why it matters, official link, date last checked, required or some applicants only, who it applies to, deadline date and type, and an optional condition text.

Publishing rule: a draft cannot be published while the publish check has a failing item.

## 9. Shared nodes and linking between roadmaps

Many rules apply to more than one roadmap. Graduate school rules apply to every graduate program. International student steps apply whatever the program. A program may add its own rules on top while the shared rules still apply.

### 9.1 How linking works

1. The editor chooses Link nodes from another roadmap.
2. They search for a roadmap, for example graduate admission, and see its graph.
3. They tick specific nodes or select all nodes.
4. They choose where to place them and whether to show them as a sub-roadmap group.
5. They keep the link in sync, so an update to the source updates every roadmap that uses it.

Linked nodes show directly inside the roadmap for users. There is no click to open another roadmap. Each roadmap therefore shows the whole picture. In the editor only, a small link marker shows which nodes are linked and offers Edit source.

### 9.2 When a source node is deleted

The concern is what happens to roadmaps that link to a deleted node. The proposal is that deletion is never silent.

- Deleting a node that is used elsewhere opens a dialog that lists every roadmap using it.
- The admin must pick one of three choices before the delete is allowed. Keep a copy in each roadmap detaches the node and keeps it as local content. Remove it and reconnect the routes removes the node from each linking roadmap and joins the nodes before and after it. Replace it asks for another node to take its place.
- If the node is archived instead of deleted, it stays visible to users until every roadmap is resolved.
- A linking roadmap shows an editor-only Source removed warning on the node, in an icon and words, with the same three choices.
- The publish check fails on Linked node source removed.
- Owners of the linking roadmaps are told.

### 9.3 Scope for the first build

The design supports picking individual nodes. The first build should link whole blocks and sub-roadmaps, because that is simpler to keep consistent. Linking single nodes follows once the deletion rules are proven.

## 10. Node type registry

Node styles and the legend are one site-wide registry maintained by admins. They are not set per program and they do not change per roadmap.

- A node stores only a type key such as `key_step`. The frontend looks the key up in the registry and renders the properties it finds. The backend registry keeps integrity, so a node cannot use a type that does not exist.
- The legend is derived from the registry, so every roadmap shows the same legend.
- Statuses such as done, in progress and skipped, and connector styles such as the route line, the dotted connector and the stage divider, live in the same registry. Each has its own editor with a live preview and property fields, like node types.

| Property | Notes |
| --- | --- |
| Key | Stable id such as `key_step`. Locked after creation. |
| Display name | Shown in the palette and the legend. |
| Shape | From a fixed list such as rounded box, pill, dashed box, container. |
| Fill and border | Color, border width and corner radius. |
| Text color and font weight | Chosen from the allowed set. |
| Icon | From the icon set. |
| Meaning | The legend text. |
| Status | Active or Deprecated. |

The editor has a live preview next to the property fields. The preview shows the node alone, inside a short route snippet and as a legend row, and it can show each status mark. The fields use controls that match the property:

| Property | Control |
| --- | --- |
| Shape | Pick from predefined shapes such as rounded box, pill, diamond, hexagon, circle, dashed box and container. |
| Corner radius | A number field with up and down steppers and a unit select such as px, em, rem or percent. |
| Border | Width as a number with a unit, a style select, and a color field. |
| Font weight | Pick from predefined weights such as Regular, Medium, SemiBold and Bold. |
| Icon | Pick an icon library and an icon name. The glyph renders in the preview as soon as it is chosen. |
| Colors | Token swatches plus a hex field. |

Rules:

- A type that is used by nodes cannot be deleted. It can only be deprecated.
- Admins edit a fixed set of properties and not free-form CSS. A fixed set lets the system validate every change.
- Validation checks text contrast of at least 4.5 to 1, and requires every type to have an icon or a distinct shape in addition to color.
- A change to the registry applies to every roadmap, so the editor shows a preview of the legend before saving.

## 11. Layout rules for manually built graphs

Graphs are laid out by hand, so the design must say what happens to gaps and loose nodes.

- Nodes sit in stage bands and snap to a grid. Positions are stored.
- Deleting a node on the route reconnects the node before it to the node after it.
- Close the gap on delete is on by default. It collapses the empty cell and pulls the following nodes up. Branches keep their manual positions until the admin runs Tidy up.
- The editor has a Layout menu with Tidy up, Close gaps and Snap to grid.
- A disconnected node is flagged in the editor with a Not on the route marker. The admin can connect it to the route, mark it as do any time, or delete it.
- The published roadmap never shows an empty band. Each stage hugs its content.
- Disconnected nodes are held back from users and always shown in the admin view. A roadmap with disconnected nodes is unhealthy, so publishing it needs an explicit confirmation that lists the held back nodes.

## 12. Roadmap health

The roadmap list shows which roadmaps need fixing, as a precaution.

- A Needs attention badge shows a count and the top reason, in an icon and words. Healthy rows show Healthy.
- A filter shows only roadmaps that need attention and the list header says how many.
- A details view lists each issue with links to Open in editor and Open publish check.

Triggers:

| Trigger | Checked |
| --- | --- |
| Disconnected nodes | On every save |
| Linked node source removed | When the source changes |
| Broken official link | By a scheduled link check and from user reports |
| Verification overdue | By date last checked, with a limit set by the team |
| Open user reports | When a report arrives |

## 13. Data model sketch

This is a starting point for engineering to refine.

| Entity | Key fields |
| --- | --- |
| node_type | key, display_name, shape, fill, border_color, border_width, radius, text_color, font_weight, icon, meaning, status |
| roadmap | id, title, program, degree, status, current_version |
| stage | id, roadmap_id, label, position |
| node | id, roadmap_id, type_key, label, stage_id, grid_x, grid_y, why, source_url, checked_on, applies_to, deadline_date, deadline_type, condition_text |
| edge | from_node, to_node, kind such as route or dotted |
| link | id, roadmap_id, source_node_id, mode such as synced or copy, group_id |
| version | roadmap_id, number, snapshot, state such as draft, published, archived |
| user_node_status | user_id, node_id, status, updated_at |
| report | id, node_id, reason, state |

Key rules:

- `node.type_key` must exist in `node_type`.
- A synced link points at one source node. Reading a linked node returns the source content.
- Deleting a source node with synced links is blocked until each link is resolved.
- Statuses belong to the user and node, never to a roadmap version.

## 14. Accessibility

- Every color is paired with a shape or an icon. This applies to node kinds, statuses, recommended and alternative markers, and errors.
- Text contrast is at least 4.5 to 1, and non-text parts such as icons and borders at least 3 to 1. The kit input borders are too light and should be darkened.
- The hover menu has a keyboard route. A focused step opens the same menu, and every item is a button.
- The route order is the reading order for screen readers. Statuses are read as words.
- Icon-only buttons have an accessible name, for example Close.
- Nothing is conveyed by faded text.
- Motion respects the reduced motion setting.

## 15. Prototype and screen inventory

The hi-fi file includes a clickable prototype with 372 connections and 15 flow starting points as of the last wiring pass.

Flows:

- Guest to account: home, sign up, onboarding, signed-in home.
- Returning user: sign in, home, roadmap, dashboard, deadlines, profile.
- Forgot password and the wrong password state.
- Search: suggestions, results, roadmap.
- Roadmap: step drawer, report a problem, report sent.
- Signed-in tracking: hover menu, signed-in step drawer.
- Authoring: roadmap list, new roadmap, editor, step details, preview, publish check, history, reports.
- Shared nodes: block library, link nodes, delete, source removed, layout and gaps.

Not built or not connected:

- The MS roadmap for international applicants and the Version B roadmaps.
- Eight of sixteen dashboard widgets.
- The admin Sources and Settings pages.
- State changes such as choosing a status, because Figma prototypes cannot show them.
- Figma only links frames on one page, so all screens sit on one page in sections.

## 16. Alternatives considered and risks

Alternatives:

| Option | Why not |
| --- | --- |
| Numbered zigzag trail with phase nodes | Not intuitive. It forced a flow where the roadmap is really a graph. |
| Faded or locked steps for steps that do not apply | Hides the full picture and fails accessibility. |
| Automatic progress counting | Guesses. The user knows what they did. |
| Styles set per program | Makes roadmaps inconsistent and admin work heavier. |
| Free-form CSS in the registry | Cannot be validated for contrast or consistency. |
| Copying shared rules into each roadmap | The copies drift apart. |

Risks:

- Linked nodes add real complexity. Deletion, versioning and ownership must be right, or users see stale or missing steps.
- A registry change has a wide blast radius, so it needs a preview and a clear rollback.
- Manually laid out graphs drift. Tidy up and the publish check reduce this.
- Dates and rules go stale. Verification dates and the link check must run.
- Hover does not exist on touch screens, so the tap menu must be built and tested.
- The graph needs a plan for small screens. The design so far is desktop at 1440 wide.

## 17. Open questions

Settled in review: personalization and tracking are version two. Disconnected nodes are held back from users, shown to admins, and need a confirmation to publish. Spring dates and other dynamic values are mock. The nav needs no active state.

1. Which limit makes a verification overdue?
2. Who can be an editor, and do we need roles beyond editor?
3. Do we link whole blocks first and single nodes later, as proposed?
4. For version two, how do sub steps roll up into progress, and how do alternatives and shared sub-roadmaps count?
5. Where is a guest's progress kept, if we ever allow it, and is it local only?
6. Should red stay for errors, given the rest of the interface is black and white?
7. Should the held back disconnected nodes also block publishing entirely above some number?

## 18. Next steps

1. Review this RFC and settle the open questions.
2. Finish the remaining screens, starting with the MS international roadmap.
3. Test the prototype with a few applicants, focusing on the graph, the hover menu and the legend.
4. Spike the registry renderer and the graph layout with a small roadmap.
5. Update the lo-fi file and the Milestone report so they match the decisions here.

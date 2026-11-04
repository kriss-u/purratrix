import { z } from 'zod'
import { ConditionClause, upgradeLegacyCondition } from './conditions'

/** Node types that older roadmaps used for the start and end of the route. They are converted into start and end lines on steps when a document is read. */
export const LEGACY_MARKER_TYPES = ['start', 'end']

/** Node types whose title is optional: a plain group draws no title, so it may be left empty. */
export const UNTITLED_TYPES = ['group_box']

/** How a stage divider is drawn: a vertical or horizontal bar, with its label on any side. */
export const StageOrientation = z.enum(['vertical', 'horizontal'])
export const StageLabelSide = z.enum(['top', 'right', 'bottom', 'left'])

/** Which side of a step a start or end line leaves from, and how long it is. */
export const LeadLine = z.object({
  side: z.enum(['top', 'right', 'bottom', 'left']),
  length: z.number().min(20).max(400),
})

export const ParamValue = z.union([z.string(), z.number(), z.boolean()])

/** A step's detail page: what the step is, in markdown. Drafts saved before the field was renamed from `why` are read as if they said `details`. */
const NodeContentShape = z.object({
  title: z.string().max(120),
  details: z.string().max(2000).default(''),
  links: z
    .array(
      z.object({
        label: z.string().max(120),
        url: z.string(),
        sourceId: z.string().optional(),
      }),
    )
    .default([]),
  checkedOn: z.iso.date().optional(),
  /** Who the step is for: every clause must hold. Empty means everyone. See `conditions.ts`. */
  condition: z.array(ConditionClause).default([]),
  /** A kind of deadline (priority, regular, ...). It follows the roadmap's term unless `date` is set, which overrides it for this step. */
  deadline: z.object({ type: z.string(), date: z.iso.date().optional() }).optional(),
  /** A note for a condition the facets cannot say, such as "If you have AP credit". It is drawn on the step after who it is for. */
  conditionText: z.string().max(80).optional(),
  rule: z.null().default(null),
})

export const NodeContent = z.preprocess((input) => {
  if (input && typeof input === 'object' && 'why' in input && !('details' in input)) {
    const { why, ...rest } = input as Record<string, unknown>
    return upgradeLegacyCondition({ ...rest, details: why })
  }
  return input && typeof input === 'object' ? upgradeLegacyCondition(input as Record<string, unknown>) : input
}, NodeContentShape)

/**
 * A link from a step to the step it is an instance of, in a bucket (a document of reusable items). The step keeps a full copy of its values, but any
 * field not listed in its `overrides` is read from the master every time the roadmap is compiled; a listed field is the step's own, even when empty.
 * Masters can be instances too, up to `MAX_REF_DEPTH` levels.
 */
export const NodeRef = z.object({
  bucketId: z.string(),
  nodeId: z.string(),
  /** For the steps of an imported group or chain: the instance that was placed as the item's root. Its position moves the whole item while the layout follows the master. */
  anchorId: z.string().optional(),
})
export const EdgeRef = z.object({ bucketId: z.string(), edgeId: z.string() })
export type NodeRefT = z.infer<typeof NodeRef>

/** The fields of a step that a link can inherit, and so can be overridden. The step's id, parent and stage are always the roadmap's own. */
export const INHERITED_NODE_FIELDS = ['title', 'details', 'links', 'checkedOn', 'condition', 'deadline', 'conditionText', 'typeKey', 'anytime', 'autoFit', 'startLine', 'endLine', 'titlePos', 'x', 'y', 'w', 'h'] as const
export const INHERITED_EDGE_FIELDS = ['connectorKey', 'sourceHandle', 'targetHandle', 'via', 'viaAuto'] as const
/** How many levels of masters are followed: an instance of an instance of an instance of an instance. */
export const MAX_REF_DEPTH = 4

const Placement = z.object({
  id: z.string(),
  typeKey: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  stageId: z.string().optional(),
  parentId: z.string().optional(),
  anytime: z.boolean().default(false),
  startLine: LeadLine.optional(),
  endLine: LeadLine.optional(),
  /** On: a step is as wide as its title needs (no wrapping) and a group hugs the steps inside it. Resizing by hand turns it off. */
  autoFit: z.boolean().optional(),
  /** Where a group's title starts, from the group's top left corner. Missing means the default (14, 10). Resizing a group from the left or top keeps the title where it was. */
  titlePos: z.object({ x: z.number(), y: z.number() }).optional(),
})

export const DocNode = z.discriminatedUnion('source', [
  Placement.extend({ source: z.literal('inline'), content: NodeContent, ref: NodeRef.optional(), overrides: z.array(z.string()).optional() }),
  Placement.extend({
    source: z.literal('block'),
    blockId: z.string(),
    params: z.record(z.string(), ParamValue).default({}),
    /**
     * Where this roadmap puts the block's steps, when it moved them from the places the density gives them: each step's top left corner measured from the
     * top left of the block's steps area (see `blockLayout`). Only positions are kept here; the steps' words, types and connectors always come from the block.
     * Auto-arrange and changing the density clear it.
     */
    stepOffsets: z.record(z.string(), z.object({ x: z.number(), y: z.number() })).optional(),

  }),
])

export const RoadmapDoc = z.object({
  schemaVersion: z.literal(1),
  /**
   * The spacing preset this roadmap is arranged with. The steps of a shared block are spread with it, and again whenever the block changes, so they always
   * sit the way this roadmap's own steps do. Missing means balanced.
   */
  density: z.enum(['compact', 'balanced', 'comfortable']).optional(),
  /**
   * Whether this roadmap's arrangement also tidies: groups (and the steps of shared blocks) are fitted to their text and shrunk to hold what is in them.
   * Missing means off. Stored with the density so a changed shared block is laid out the same way again.
   */
  tidy: z.boolean().optional(),
  /** Whether auto format spreads the steps inside each group evenly. Missing means on. */
  spread: z.boolean().optional(),
  /** Whether auto format shrinks each group to just hold its steps and title. Missing means on. */
  shrinkGroups: z.boolean().optional(),
  /** Whether the editor snaps steps to the grid for this roadmap. Missing means on. */
  snap: z.boolean().optional(),
  rootNodeId: z.string(),
  stages: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      x: z.number().default(0),
      y: z.number().default(0),
      /** The length of the bar, whichever way it runs. (x, y) is where it starts: the top for a vertical bar, the left end for a horizontal one. */
      h: z.number().default(70),
      /** Missing means vertical. */
      orientation: StageOrientation.optional(),
      /** Where the label sits. When missing it is below a vertical bar and to the left of a horizontal one. */
      labelSide: StageLabelSide.optional(),
      /** When set, the stage is glued to this connector: it sits on the connector `at` of the way along its path (0 to 1) and moves with it. */
      connectorId: z.string().optional(),
      at: z.number().min(0).max(1).optional(),
    }),
  ),
  nodes: z.array(DocNode),
  edges: z.array(
    z.object({
      id: z.string(),
      source: z.string(),
      target: z.string(),
      sourceHandle: z.string().optional(),
      targetHandle: z.string().optional(),
      connectorKey: z.string(),
      via: z.array(z.object({ x: z.number(), y: z.number() })).optional(),
      /** The bend points in `via` were worked out by the editor to go around steps, not placed by hand. The editor works them out again when steps move. Readers just draw them. */
      viaAuto: z.boolean().optional(),
      /** The connector this one is an instance of, and which of its fields are its own (see `NodeRef`). */
      ref: EdgeRef.optional(),
      overrides: z.array(z.string()).optional(),
    }),
  ),
  /**
   * Only in a bucket: the items a roadmap can import. An item is a step, a group with its steps, or a connected selection, named and anchored at `rootId`.
   * Its members are the root, every step inside it (by parent), and the connectors between them.
   */
  items: z.array(z.object({ id: z.string(), name: z.string().max(120), rootId: z.string(), memberIds: z.array(z.string()).optional() })).optional(),
  /** Steps of an imported item that the author deleted from this roadmap (`<anchor id>/<master id>`), so they do not come back when the item is synced. */
  hiddenRefs: z.array(z.string()).optional(),
}).superRefine((doc, ctx) => {
  doc.nodes.forEach((n, i) => {
    if (n.source === 'inline' && !n.content.title.trim() && !LEGACY_MARKER_TYPES.includes(n.typeKey) && !UNTITLED_TYPES.includes(n.typeKey)) {
      ctx.addIssue({ code: 'custom', path: ['nodes', i, 'content', 'title'], message: 'Title is required' })
    }
  })
})

export type NodeContentT = z.infer<typeof NodeContent>
export type RoadmapDocT = z.infer<typeof RoadmapDoc>
export type LeadLineT = z.infer<typeof LeadLine>
export type DocNodeT = z.infer<typeof DocNode>

/**
 * Parses untrusted input into a roadmap document or throws a ZodError listing every problem.
 */
export function parseRoadmapDoc(input: unknown): RoadmapDocT {
  return RoadmapDoc.parse(input)
}

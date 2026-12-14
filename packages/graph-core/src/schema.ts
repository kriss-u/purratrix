import { z } from 'zod'
import { ConditionClause, upgradeLegacyCondition } from './conditions.ts'
import { RelativeDue } from './due.ts'

/** Node types that older roadmaps used for the start and end of the route. They are converted into start and end lines on steps when a document is read. */
export const LEGACY_MARKER_TYPES = ['start', 'end']

/** Node types whose title is optional: a plain group draws no title, so it may be left empty. */
export const UNTITLED_TYPES = ['group_box']

/** How a stage divider is drawn: a vertical or horizontal bar, with its label on any side. */
export const StageOrientation = z.enum(['vertical', 'horizontal'])
/** Which end of a stage divider its label sits at. */
export const StageLabelSide = z.enum(['top', 'right', 'bottom', 'left'])

/** Which side of a step a start or end line leaves from, and how long it is. */
export const LeadLine = z.object({
  /** The side of the step the line leaves from. */
  side: z.enum(['top', 'right', 'bottom', 'left']),
  /** How long the line is, in pixels: 20 to 400. */
  length: z.number().min(20).max(400),
})

/** A step's detail page: what the step is, in markdown. Drafts saved before the field was renamed from `why` are read as if they said `details`. */
const NodeContentShape = z.object({
  /** What the step is called, as drawn on it: at most 120 characters. Required, except on a plain group. */
  title: z.string().max(120),
  /** Markdown shown in the step's drawer, at most 2,000 characters. Authored content: render it as untrusted. */
  details: z.string().max(2000).default(''),
  /** Links shown in the step's drawer. */
  links: z
    .array(
      z.object({
        /** The text shown for the link. */
        label: z.string().max(120),
        /** Where it goes. Authored content: check it before rendering it as a link. */
        url: z.string(),
        /** Unused; kept so older documents still read. Citations live in the API's `step_source` table instead. */
        sourceId: z.string().optional(),
      }),
    )
    .default([]),
  /** The day an editor last checked the step against its sources, as an ISO date. */
  checkedOn: z.iso.date().optional(),
  /** Who the step is for: every clause must hold. Empty means everyone. See `conditions.ts`. */
  condition: z.array(ConditionClause).default([]),
  /** A kind of deadline (priority, regular, ...). It follows the roadmap's term unless `date` is set, which overrides it for this step. */
  deadline: z
    .object({
      /** The key of the kind of deadline, or `custom` for a date of the step's own. */
      type: z.string(),
      /** A date for this step alone, as an ISO date, overriding the term's. */
      date: z.iso.date().optional(),
    })
    .optional(),
  /** A deadline that differs per person: so long after they started, or after they finished another step (see `due.ts`). A step has this or `deadline`. */
  due: RelativeDue.optional(),
  /** A note for a condition the facets cannot say, such as "If you have AP credit". It is drawn on the step after who it is for. */
  conditionText: z.string().max(80).optional(),
  /** Always null. A field older documents had; kept so they still read. */
  rule: z.null().default(null),
})

/** The Zod schema of a node's content: its title, details, links, condition and deadline. Older documents are upgraded as they are read. */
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
 *
 * The API stores `bucketId` in a link table with a foreign key to the bucket, not in the stored document, and puts it back whenever it reads one, so
 * every document this schema sees has it.
 */
export const NodeRef = z.object({
  /** The bucket the master step is in. */
  bucketId: z.string(),
  /** The master step's id in that bucket. */
  nodeId: z.string(),
  /** For the steps of an imported group or chain: the instance that was placed as the item's root. Its position moves the whole item while the layout follows the master. */
  anchorId: z.string().optional(),
})
/** A link from a connector to the bucket connector it is an instance of (see `NodeRef`). */
export const EdgeRef = z.object({
  /** The bucket the master connector is in. */
  bucketId: z.string(),
  /** The master connector's id in that bucket. */
  edgeId: z.string(),
})
/** A link from a step to its master step in a bucket (see `NodeRef`). */
export type NodeRefT = z.infer<typeof NodeRef>

/** The fields of a step that a link can inherit, and so can be overridden. The step's id, parent and stage are always the roadmap's own. */
export const INHERITED_NODE_FIELDS = ['title', 'details', 'links', 'checkedOn', 'condition', 'deadline', 'due', 'conditionText', 'typeKey', 'anytime', 'autoFit', 'startLine', 'endLine', 'titlePos', 'x', 'y', 'w', 'h'] as const
/** The fields of a connector that a link can inherit, and so can be overridden. */
export const INHERITED_EDGE_FIELDS = ['connectorKey', 'sourceHandle', 'targetHandle', 'via', 'viaAuto'] as const
/** How many levels of masters are followed: an instance of an instance of an instance of an instance. */
export const MAX_REF_DEPTH = 4

const Placement = z.object({
  /** The node's id: unique in the document, and kept across versions so readers' marks and citations stay on it. */
  id: z.string(),
  /** The key of its node type in the registry. */
  typeKey: z.string(),
  /** Left edge, in canvas pixels; inside a group, from the group's left edge. */
  x: z.number(),
  /** Top edge, in canvas pixels; inside a group, from the group's top edge. */
  y: z.number(),
  /** Width, in pixels. */
  w: z.number(),
  /** Height, in pixels. */
  h: z.number(),
  /** Unused; kept so older documents still read. Stages are found from where they sit on the route. */
  stageId: z.string().optional(),
  /** The group or container it sits in. */
  parentId: z.string().optional(),
  /** Whether an editor confirmed it stands alone, off the route, on purpose ("do any time"). */
  anytime: z.boolean().default(false),
  /** A line drawn into this step marking where the route starts. Only the first step has one. */
  startLine: LeadLine.optional(),
  /** A line drawn out of this step marking where the route ends. Only the last step has one. */
  endLine: LeadLine.optional(),
  /** On: a step is as wide as its title needs (no wrapping) and a group hugs the steps inside it. Resizing by hand turns it off. */
  autoFit: z.boolean().optional(),
  /** Where a group's title starts, from the group's top left corner. Missing means the default (14, 10). Resizing a group from the left or top keeps the title where it was. */
  titlePos: z
    .object({
      /** From the group's left edge, in pixels. */
      x: z.number(),
      /** From the group's top edge, in pixels. */
      y: z.number(),
    })
    .optional(),
})

/** The Zod schema of a node in a document: a step, task, note, group or container, with its place, size and content. */
export const DocNode = Placement.extend({
  /** Always `inline`: the node's content is in the document. The only kind left; kept so the format can grow. */
  source: z.literal('inline'),
  /** Its title, details, links, condition and deadline. */
  content: NodeContent,
  /** The bucket step it is an instance of, if it is linked. */
  ref: NodeRef.optional(),
  /** For a linked step: the fields that are its own rather than the master's. */
  overrides: z.array(z.string()).optional(),
})

/**
 * The Zod schema of a roadmap document: what the editor saves as a draft and publishing compiles. A bucket (reusable steps) is a document of the same
 * shape with `items`. Validate anything that claims to be a document with it (see `parseRoadmapDoc`).
 */
export const RoadmapDoc = z.object({
  /** The format's version. Always 1; older shapes are upgraded as they are read. */
  schemaVersion: z.literal(1),
  /**
   * The spacing preset this roadmap is arranged with. Missing means balanced.
   */
  density: z.enum(['compact', 'balanced', 'comfortable']).optional(),
  /**
   * Whether this roadmap's arrangement also tidies: groups are fitted to their text and shrunk to hold what is in them. Missing means off.
   */
  tidy: z.boolean().optional(),
  /** Whether auto format spreads the steps inside each group evenly. Missing means on. */
  spread: z.boolean().optional(),
  /** Whether auto format shrinks each group to just hold its steps and title. Missing means on. */
  shrinkGroups: z.boolean().optional(),
  /** Whether the editor snaps steps to the grid for this roadmap. Missing means on. */
  snap: z.boolean().optional(),
  /** Unused by the compiler, which finds the route's start from the start line; kept so older documents still read. */
  rootNodeId: z.string(),
  /** The stage dividers. */
  stages: z.array(
    z.object({
      /** The stage's id in the document. */
      id: z.string(),
      /** The stage's name, as drawn. */
      label: z.string(),
      /** Where the bar starts, from the left, in canvas pixels. */
      x: z.number().default(0),
      /** Where the bar starts, from the top, in canvas pixels. */
      y: z.number().default(0),
      /** The length of the bar, whichever way it runs. (x, y) is where it starts: the top for a vertical bar, the left end for a horizontal one. */
      h: z.number().default(70),
      /** Missing means vertical. */
      orientation: StageOrientation.optional(),
      /** Where the label sits. When missing it is below a vertical bar and to the left of a horizontal one. */
      labelSide: StageLabelSide.optional(),
      /** When set, the stage is glued to this connector: it sits on the connector `at` of the way along its path (0 to 1) and moves with it. */
      connectorId: z.string().optional(),
      /** How far along `connectorId` the stage sits, from 0 at the source to 1 at the target. */
      at: z.number().min(0).max(1).optional(),
    }),
  ),
  /** Every step, task, note, group and container. */
  nodes: z.array(DocNode),
  /** Every connector. */
  edges: z.array(
    z.object({
      /** The edge's id in the document. */
      id: z.string(),
      /** The id of the node it leaves from. */
      source: z.string(),
      /** The id of the node it goes to. */
      target: z.string(),
      /** The side of the source it leaves from, when an editor fixed one. */
      sourceHandle: z.string().optional(),
      /** The side of the target it arrives at, when an editor fixed one. */
      targetHandle: z.string().optional(),
      /** The key of its connector type in the registry. */
      connectorKey: z.string(),
      /** The corners it passes through, in canvas pixels. */
      via: z
        .array(
          z.object({
            /** From the left. */
            x: z.number(),
            /** From the top. */
            y: z.number(),
          }),
        )
        .optional(),
      /** The bend points in `via` were worked out by the editor to go around steps, not placed by hand. The editor works them out again when steps move. Readers just draw them. */
      viaAuto: z.boolean().optional(),
      /** The connector this one is an instance of, and which of its fields are its own (see `NodeRef`). */
      ref: EdgeRef.optional(),
      /** For a linked connector: the fields that are its own rather than the master's. */
      overrides: z.array(z.string()).optional(),
    }),
  ),
  /**
   * Only in a bucket: the items a roadmap can import. An item is a step, a group with its steps, or a connected selection, named and anchored at `rootId`.
   * Its members are the root, every step inside it (by parent), and the connectors between them.
   */
  items: z
    .array(
      z.object({
        /** The item's id in the bucket. */
        id: z.string(),
        /** The item's name, as editors pick it from the bucket. */
        name: z.string().max(120),
        /** The step or group the item is anchored at. */
        rootId: z.string(),
        /** The nodes it includes besides those found from `rootId`, for a connected selection. */
        memberIds: z.array(z.string()).optional(),
      }),
    )
    .optional(),
  /** Steps of an imported item that the author deleted from this roadmap (`<anchor id>/<master id>`), so they do not come back when the item is synced. */
  hiddenRefs: z.array(z.string()).optional(),
}).superRefine((doc, ctx) => {
  doc.nodes.forEach((n, i) => {
    if (n.source === 'inline' && !n.content.title.trim() && !LEGACY_MARKER_TYPES.includes(n.typeKey) && !UNTITLED_TYPES.includes(n.typeKey)) {
      ctx.addIssue({ code: 'custom', path: ['nodes', i, 'content', 'title'], message: 'Title is required' })
    }
  })
})

/** A node's content, as `NodeContent` reads it. */
export type NodeContentT = z.infer<typeof NodeContent>
/** A roadmap (or bucket) document, as `RoadmapDoc` reads it. */
export type RoadmapDocT = z.infer<typeof RoadmapDoc>
/** A start or end line, as `LeadLine` reads it. */
export type LeadLineT = z.infer<typeof LeadLine>
/** A node of a document, as `DocNode` reads it. */
export type DocNodeT = z.infer<typeof DocNode>
/** A connector of a document. */
export type DocEdgeT = RoadmapDocT['edges'][number]

/**
 * Parses untrusted input into a roadmap document or throws a ZodError listing every problem.
 */
export function parseRoadmapDoc(input: unknown): RoadmapDocT {
  return RoadmapDoc.parse(input)
}

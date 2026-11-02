import { z } from 'zod'

/** Node types for the start and end of the route. Their label is optional. */
export const MARKER_TYPES = ['start', 'end']

export const ParamValue = z.union([z.string(), z.number(), z.boolean()])

export const NodeContent = z.object({
  title: z.string().max(120),
  why: z.string().max(2000).default(''),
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
  requirement: z.enum(['required', 'some']).default('required'),
  appliesTo: z.string().max(200).optional(),
  deadline: z.object({ date: z.iso.date(), type: z.string() }).optional(),
  conditionText: z.string().max(80).optional(),
  rule: z.null().default(null),
})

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
  stages: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      x: z.number().default(0),
      y: z.number().default(0),
      h: z.number().default(70),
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
    }),
  ),
}).superRefine((doc, ctx) => {
  doc.nodes.forEach((n, i) => {
    if (n.source === 'inline' && !n.content.title.trim() && !MARKER_TYPES.includes(n.typeKey)) {
      ctx.addIssue({ code: 'custom', path: ['nodes', i, 'content', 'title'], message: 'Title is required' })
    }
  })
})

export type NodeContentT = z.infer<typeof NodeContent>
export type RoadmapDocT = z.infer<typeof RoadmapDoc>
export type DocNodeT = z.infer<typeof DocNode>

/**
 * Parses untrusted input into a roadmap document or throws a ZodError listing every problem.
 */
export function parseRoadmapDoc(input: unknown): RoadmapDocT {
  return RoadmapDoc.parse(input)
}

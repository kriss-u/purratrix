/**
 * The tools an editor's agent gets over MCP. They read roadmaps and sources, and make edits that go into a proposal for a person to review: the same
 * edit tools our own assistant uses (assistant/workspace.ts), each with the roadmap it is for. Like ours, an agent cannot publish, delete, change who
 * can open a roadmap, or create configuration; it can only propose.
 *
 * @module
 */

import { z } from 'zod'
import { agentEdit, AgentError, agentRoadmaps, discardAgentRun, MAX_READ_CHARS, readSourceText, roadmapBrief, submitAgentRun } from '../assistant/agent.ts'
import { argsSchema, EDIT_TOOLS, TOOLS } from '../assistant/workspace.ts'
import { decodeId } from '../ids.ts'
import type { User } from '../users.ts'
import { ToolError, type McpServer, type McpTool, type ToolResult } from './protocol.ts'

const RoadmapArg = z.string().min(1).max(64).describe('The roadmap’s id, from list_roadmaps.')

/** The roadmap a tool call names, or a refusal the model can act on. */
function roadmapOf(args: { roadmap: string }): string {
  const id = decodeId(args.roadmap)
  if (!id) throw new ToolError('There is no roadmap with that id. Call list_roadmaps for the ids.')
  return id
}

/** Runs a tool body, turning the agent module's refusals into ones the model reads. */
async function refusing<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f()
  } catch (e) {
    if (e instanceof AgentError) throw new ToolError(e.message)
    throw e
  }
}

/** A tool whose arguments are checked with Zod before it runs; bad arguments go back to the model as a refusal. */
function tool<S extends z.ZodObject>(spec: { name: string; title: string; description: string; args: S; annotations: McpTool<User>['annotations']; run: (args: z.infer<S>, user: User) => Promise<ToolResult> }): McpTool<User> {
  return {
    name: spec.name,
    title: spec.title,
    description: spec.description,
    inputSchema: argsSchema(spec.args),
    annotations: spec.annotations,
    run: async (raw, user) => {
      const parsed = spec.args.safeParse(raw)
      if (!parsed.success) throw new ToolError(`Bad arguments: ${parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || '(top)'}: ${i.message}`).join('; ')}`)
      return refusing(() => spec.run(parsed.data, user))
    },
  }
}

const json = (value: unknown): ToolResult => ({ text: JSON.stringify(value), structured: value })

/** Names for people, by edit tool. */
const TITLES: Record<(typeof EDIT_TOOLS)[number], string> = {
  add_step: 'Add a step',
  update_item: 'Change a step or task',
  move_step: 'Move a step',
  remove_step: 'Remove a step',
  set_stage: 'Set a stage',
  add_task: 'Add a task',
  remove_task: 'Remove a task',
  propose_attribute: 'Propose an attribute',
  propose_period: 'Propose a period',
  propose_deadline_kind: 'Propose a kind of deadline',
}

/** The edit tools, each taking the roadmap it is for as well as the arguments our own assistant gives it. */
const editTools = EDIT_TOOLS.map((name) =>
  tool({
    name,
    title: TITLES[name],
    description: `${TOOLS[name].description} The change goes into your proposal for this roadmap, not the draft; an editor reviews it after submit_proposal.`,
    args: z.object({ roadmap: RoadmapArg, ...(TOOLS[name].args as z.ZodObject).shape }),
    // Removing a step only changes the proposal, which a person reviews before anything happens; clients may still want to ask first.
    annotations: { readOnlyHint: false, destructiveHint: name.startsWith('remove_'), idempotentHint: false, openWorldHint: false },
    run: async ({ roadmap, ...args }, user) => {
      const r = await agentEdit(roadmapOf({ roadmap }), user.id, name, args)
      return { ...json(r.answer), isError: !r.ok }
    },
  }),
)

/** Every tool, in the order an agent would use them. */
export const AGENT_TOOLS: McpTool<User>[] = [
  tool({
    name: 'list_roadmaps',
    title: 'List roadmaps',
    description: 'Lists the roadmaps on this site with their ids, and whether an agent’s proposal is open or waiting for review on each.',
    args: z.object({ query: z.string().max(120).optional().describe('Only roadmaps whose title contains this.') }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async ({ query }) => json({ roadmaps: await agentRoadmaps(query ?? null) }),
  }),
  tool({
    name: 'get_roadmap',
    title: 'Read a roadmap',
    description:
      'Everything needed to work on a roadmap: the site’s configuration (task types, attributes and their options, kinds of deadline, periods), the roadmap’s steps and tasks with their ids (your open proposal if you have one, otherwise the draft), and its sources. Call it before editing, and again to see your proposal.',
    args: z.object({ roadmap: RoadmapArg }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (args, user) => ({ text: await roadmapBrief(roadmapOf(args), user.id) }),
  }),
  tool({
    name: 'read_source',
    title: 'Read a source',
    description: `Reads one of the roadmap’s sources (files and web pages editors added), page by page, up to about ${MAX_READ_CHARS.toLocaleString('en')} characters at a time. Cite what you use by its number and page.`,
    args: z.object({
      roadmap: RoadmapArg,
      source: z.number().int().min(1).max(1000).describe('The source’s number, from get_roadmap.'),
      from_page: z.number().int().min(1).optional().describe('The first page to read; default 1.'),
      to_page: z.number().int().min(1).optional().describe('The last page to read; default the end.'),
    }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (args, user) => ({ text: await readSourceText(roadmapOf(args), user.id, args.source, args.from_page, args.to_page) }),
  }),
  ...editTools,
  tool({
    name: 'submit_proposal',
    title: 'Submit the proposal',
    description: 'Ends your proposal for this roadmap and puts it up for review. An editor sees it in the roadmap’s Assistant panel, with your summary, and applies it or not.',
    args: z.object({ roadmap: RoadmapArg, summary: z.string().trim().min(1).max(1500).describe('A few sentences for the editor: what you changed, and anything you were unsure about.') }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    run: async ({ roadmap, summary }, user) => {
      const r = await submitAgentRun(roadmapOf({ roadmap }), user.id, summary)
      return json({ ...r, note: r.status === 'ready' ? 'Submitted. An editor reviews it in the Assistant panel.' : 'Your proposal changed nothing, so it was dropped.' })
    },
  }),
  tool({
    name: 'discard_proposal',
    title: 'Discard the proposal',
    description: 'Throws away your open proposal for this roadmap. The draft is unchanged either way.',
    args: z.object({ roadmap: RoadmapArg }),
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    run: async (args, user) => json(await discardAgentRun(roadmapOf(args), user.id)),
  }),
]

/** What an agent is told about this server when it connects. */
export const INSTRUCTIONS = `Purratrix holds roadmaps: the ordered steps a person goes through, each with tasks under it, conditions saying who a step is for, and deadlines.
You work on a roadmap's draft by proposing changes: call get_roadmap first, read sources with read_source, make edits with the edit tools, then call
submit_proposal. Nothing you do changes the draft or what readers see until an editor reviews and applies your proposal, and publishing is theirs too.
Use only the configuration keys get_roadmap lists, or propose new ones with the propose_ tools. Cite sources for what you take from them.`

/** The MCP server agents connect to. */
export const agentServer = (version: string, onError: McpServer<User>['onError']): McpServer<User> => ({
  info: { name: 'purratrix', title: 'Purratrix', version },
  instructions: INSTRUCTIONS,
  tools: AGENT_TOOLS,
  onError,
})

/**
 * The Model Context Protocol over Streamable HTTP, for a server that offers only tools and keeps no protocol state. It is small enough to write here
 * instead of taking a dependency, and the official SDK does not yet speak the current revision.
 *
 * Two generations of the protocol are answered on the same endpoint, because clients in use speak either:
 * - 2026-07-28, which is stateless: every request names its version in the `MCP-Protocol-Version` header and in `_meta`, the method in `Mcp-Method`
 *   and a tool's name in `Mcp-Name`, and the server checks that they agree with the body. `server/discover` replaces the handshake.
 * - 2025-11-25, 2025-06-18 and 2025-03-26, which begin with `initialize`. Sessions were optional then, so this server never hands one out, and each
 *   request stands on its own as it does in the newer revision.
 *
 * Every response is a single JSON object; this server never streams.
 *
 * @module
 */

/** The current revision of the protocol. */
export const MODERN_VERSION = '2026-07-28'
/** Earlier revisions still answered, newest first. */
export const LEGACY_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const
/** Every revision this server speaks, newest first. */
export const SUPPORTED_VERSIONS = [MODERN_VERSION, ...LEGACY_VERSIONS]

/** JSON-RPC and MCP error codes this server sends. */
export const ERRORS = {
  /** The body is not JSON. */
  parse: -32700,
  /** The body is JSON but not one JSON-RPC request. */
  invalidRequest: -32600,
  /** No such method. */
  methodNotFound: -32601,
  /** No such tool, or arguments that aren't an object. */
  invalidParams: -32602,
  /** Something failed on this side; the client is told nothing more. */
  internal: -32603,
  /** The MCP headers disagree with the body, or are missing. */
  headerMismatch: -32020,
  /** A protocol version this server doesn't speak. */
  unsupportedVersion: -32022,
} as const

/** What a tool returns: text for the model, and optionally the same as structured data. */
export type ToolResult = {
  /** What the model reads. */
  text: string
  /** The same as data, for clients that use it. */
  structured?: unknown
  /** Whether the tool refused or failed, which the model should see and act on (as opposed to a protocol error). */
  isError?: boolean
}

/** Hints about what a tool does, for clients deciding whether to ask the person first. */
export type ToolAnnotations = {
  /** It only reads. */
  readOnlyHint?: boolean
  /** It may undo or remove something. */
  destructiveHint?: boolean
  /** Calling it again with the same arguments does nothing more. */
  idempotentHint?: boolean
  /** It reaches outside this server. */
  openWorldHint?: boolean
}

/** A tool this server offers, and how to run it for the person who is asking. */
export type McpTool<Caller> = {
  /** Its name, which the model calls it by. */
  name: string
  /** A name for people. */
  title: string
  /** What it does and when to use it, for the model. */
  description: string
  /** Its arguments as a JSON Schema object. */
  inputSchema: Record<string, unknown>
  /** What kind of thing it does. */
  annotations: ToolAnnotations
  /** Runs it. A thrown `ToolError` becomes a refusal the model reads; anything else is an internal error. */
  run: (args: Record<string, unknown>, caller: Caller) => Promise<ToolResult>
}

/** A refusal a tool's model should read, such as an unknown roadmap. Its message goes back to the model as is, so it must not hold secrets. */
export class ToolError extends Error {}

/** The server's description of itself. */
export type ServerInfo = {
  /** Its name. */
  name: string
  /** A name for people. */
  title: string
  /** Its version. */
  version: string
}

/** What `handleMcp` serves. */
export type McpServer<Caller> = {
  /** Its name and version. */
  info: ServerInfo
  /** How to use the server, for the model, sent when the client first asks about it. */
  instructions: string
  /** Its tools, in the order they are listed. */
  tools: McpTool<Caller>[]
  /** Called for an unexpected failure in a tool, for logs. */
  onError?: (error: unknown, tool: string) => void
}

/** The HTTP answer to one POST. */
export type HttpAnswer = {
  /** The status code. */
  status: number
  /** The JSON body, or none (for a notification). */
  body?: unknown
}

type Id = string | number | null
const rpcError = (status: number, id: Id, code: number, message: string, data?: unknown): HttpAnswer => ({ status, body: { jsonrpc: '2.0', id, error: { code, message, ...(data !== undefined && { data }) } } })
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** A header value as the client sent it. `=?base64?…?=` carries a name that isn't plain ASCII (Streamable HTTP, 2026-07-28). */
function headerValue(raw: string | undefined): string | undefined {
  const m = /^=\?base64\?(.*)\?=$/.exec(raw ?? '')
  if (!m) return raw
  try {
    return Buffer.from(m[1]!, 'base64').toString('utf8')
  } catch {
    return undefined
  }
}

/** The tools as `tools/list` gives them. */
const listOf = <C>(tools: McpTool<C>[]) => tools.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: { title: t.title, ...t.annotations } }))

/**
 * Answers one POST to the MCP endpoint, for a caller whose token has already been checked. `headers` are the request's, with lower-case names.
 * Never throws: a failure inside a tool is logged through `onError` and answered as an internal error, with no detail.
 */
export async function handleMcp<C>(body: unknown, headers: Record<string, string | undefined>, server: McpServer<C>, caller: C): Promise<HttpAnswer> {
  if (!isObject(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string') return rpcError(400, null, ERRORS.invalidRequest, 'Expected one JSON-RPC 2.0 request')
  const method = body.method
  const hasId = 'id' in body
  const id: Id = typeof body.id === 'string' || typeof body.id === 'number' ? body.id : null
  if (hasId && id === null) return rpcError(400, null, ERRORS.invalidRequest, 'The id must be a string or a number')
  const params = isObject(body.params) ? body.params : {}
  // Notifications (no id) need no answer. Nothing this server does depends on them.
  if (!hasId) return { status: 202 }

  // Clients of the earlier revisions start here. No session is made: every later request stands on its own.
  if (method === 'initialize') {
    const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : ''
    const version = (LEGACY_VERSIONS as readonly string[]).includes(asked) ? asked : LEGACY_VERSIONS[0]
    return { status: 200, body: { jsonrpc: '2.0', id, result: { protocolVersion: version, capabilities: { tools: { listChanged: false } }, serverInfo: server.info, instructions: server.instructions } } }
  }

  const version = headers['mcp-protocol-version']?.trim()
  const modern = version === MODERN_VERSION
  if (version && !modern && !(LEGACY_VERSIONS as readonly string[]).includes(version))
    return rpcError(400, id, ERRORS.unsupportedVersion, 'Unsupported protocol version', { supported: SUPPORTED_VERSIONS, requested: version })

  if (modern) {
    // The headers let proxies route without reading the body, so they must say what the body says.
    const meta = isObject(params._meta) ? params._meta : {}
    const metaVersion = meta['io.modelcontextprotocol/protocolVersion']
    if (metaVersion !== undefined && metaVersion !== version) return rpcError(400, id, ERRORS.headerMismatch, 'Header mismatch: MCP-Protocol-Version differs from _meta')
    const methodHeader = headerValue(headers['mcp-method'])
    if (methodHeader === undefined) return rpcError(400, id, ERRORS.headerMismatch, 'Missing the Mcp-Method header')
    if (methodHeader !== method) return rpcError(400, id, ERRORS.headerMismatch, 'Header mismatch: Mcp-Method differs from the body')
    if (method === 'tools/call') {
      const nameHeader = headerValue(headers['mcp-name'])
      if (nameHeader === undefined) return rpcError(400, id, ERRORS.headerMismatch, 'Missing the Mcp-Name header')
      if (nameHeader !== params.name) return rpcError(400, id, ERRORS.headerMismatch, 'Header mismatch: Mcp-Name differs from the body')
    }
  }

  /** A result, with what the newer revision adds to every one. */
  const ok = (result: Record<string, unknown>): HttpAnswer => ({
    status: 200,
    body: { jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...result, _meta: { 'io.modelcontextprotocol/serverInfo': server.info } } : result },
  })
  // Lists depend on who is asking (their permissions), so clients may keep them for a while, but only for themselves.
  const cached = modern ? { ttlMs: 300_000, cacheScope: 'private' } : {}

  switch (method) {
    case 'server/discover':
      return ok({ supportedVersions: SUPPORTED_VERSIONS, capabilities: { tools: {} }, serverInfo: server.info, instructions: server.instructions, ...cached })
    case 'ping':
      return ok({})
    case 'tools/list':
      return ok({ tools: listOf(server.tools), ...cached })
    case 'tools/call': {
      const tool = server.tools.find((t) => t.name === params.name)
      if (!tool) return rpcError(200, id, ERRORS.invalidParams, 'Unknown tool')
      const args = params.arguments === undefined ? {} : params.arguments
      if (!isObject(args)) return rpcError(200, id, ERRORS.invalidParams, 'The arguments must be an object')
      try {
        const r = await tool.run(args, caller)
        return ok({ content: [{ type: 'text', text: r.text }], ...(r.structured !== undefined && { structuredContent: r.structured }), isError: !!r.isError })
      } catch (e) {
        if (e instanceof ToolError) return ok({ content: [{ type: 'text', text: e.message }], isError: true })
        server.onError?.(e, tool.name)
        // A JSON-RPC error with 200, as for any failed request: a 5xx would read as the server being down, and some clients would retry.
        return rpcError(200, id, ERRORS.internal, 'Internal error')
      }
    }
    default:
      // The newer revision asks for 404 so a client can tell an unknown method from a failed one without reading the body.
      return rpcError(modern ? 404 : 200, id, ERRORS.methodNotFound, 'Method not found')
  }
}

import assert from 'node:assert/strict'
import test from 'node:test'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { issuer } from './auth/oidc.ts'
import { bearerToken, challenge, mcpResource, metadataUrl, resourceMetadata, useKeys, verifyAccessToken } from './mcp/auth.ts'
import { ERRORS, handleMcp, LEGACY_VERSIONS, MODERN_VERSION, ToolError, type McpServer } from './mcp/protocol.ts'
import { AGENT_TOOLS } from './mcp/tools.ts'

type Caller = { name: string }
const server: McpServer<Caller> = {
  info: { name: 'test', title: 'Test', version: '1' },
  instructions: 'Be kind.',
  tools: [
    { name: 'echo', title: 'Echo', description: 'Says it back.', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true }, run: async (args, c) => ({ text: `${c.name}: ${String(args.say)}`, structured: { said: args.say } }) },
    { name: 'refuse', title: 'Refuse', description: 'Refuses.', inputSchema: { type: 'object' }, annotations: {}, run: async () => { throw new ToolError('No such roadmap.') } },
    { name: 'crash', title: 'Crash', description: 'Fails.', inputSchema: { type: 'object' }, annotations: {}, run: async () => { throw new Error('database password is hunter2') } },
  ],
}
const me = { name: 'Ada' }
const rpc = (method: string, params: Record<string, unknown> = {}, id: number | string | null = 1) => ({ jsonrpc: '2.0', ...(id !== null && { id }), method, params })
const modern = (method: string, name?: string) => ({ 'mcp-protocol-version': MODERN_VERSION, 'mcp-method': method, ...(name && { 'mcp-name': name }) })
const body = (a: { body?: unknown }) => a.body as { result?: Record<string, unknown>; error?: { code: number; message: string; data?: unknown } }

test('a client of an earlier revision starts with initialize and gets its version back, with no session', async () => {
  const a = await handleMcp(rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'c', version: '1' } }), {}, server, me)
  assert.equal(a.status, 200)
  const r = body(a).result!
  assert.equal(r.protocolVersion, '2025-06-18')
  assert.deepEqual(r.capabilities, { tools: { listChanged: false } })
  assert.equal(r.instructions, 'Be kind.')
  // A version this server doesn't know is answered with the newest earlier one, for the client to accept or not.
  assert.equal(body(await handleMcp(rpc('initialize', { protocolVersion: '2024-01-01' }), {}, server, me)).result!.protocolVersion, LEGACY_VERSIONS[0])
})

test('notifications are accepted with 202 and no body; anything but one JSON-RPC request is refused', async () => {
  assert.deepEqual(await handleMcp(rpc('notifications/initialized', {}, null), {}, server, me), { status: 202 })
  for (const bad of [[rpc('tools/list')], { method: 'tools/list' }, 'hello', null, { jsonrpc: '2.0', id: {}, method: 'tools/list' }]) {
    const a = await handleMcp(bad, {}, server, me)
    assert.equal(a.status, 400)
    assert.equal(body(a).error!.code, ERRORS.invalidRequest)
  }
})

test('earlier revisions list and call tools without the newer headers', async () => {
  const list = body(await handleMcp(rpc('tools/list'), { 'mcp-protocol-version': '2025-11-25' }, server, me)).result!
  assert.deepEqual((list.tools as { name: string }[]).map((t) => t.name), ['echo', 'refuse', 'crash'])
  assert.equal(list.resultType, undefined)
  // 2025-03-26 clients send no version header at all.
  const r = body(await handleMcp(rpc('tools/call', { name: 'echo', arguments: { say: 'hi' } }), {}, server, me)).result!
  assert.deepEqual(r.content, [{ type: 'text', text: 'Ada: hi' }])
  assert.deepEqual(r.structuredContent, { said: 'hi' })
  assert.equal(r.isError, false)
})

test('the current revision needs its headers to agree with the body', async () => {
  const ok = await handleMcp(rpc('tools/list', { _meta: { 'io.modelcontextprotocol/protocolVersion': MODERN_VERSION } }), modern('tools/list'), server, me)
  assert.equal(ok.status, 200)
  const r = body(ok).result!
  assert.equal(r.resultType, 'complete')
  assert.equal(r.cacheScope, 'private')
  assert.equal(typeof r.ttlMs, 'number')
  assert.deepEqual((r._meta as Record<string, unknown>)['io.modelcontextprotocol/serverInfo'], server.info)

  const missing = await handleMcp(rpc('tools/list'), { 'mcp-protocol-version': MODERN_VERSION }, server, me)
  assert.equal(missing.status, 400)
  assert.equal(body(missing).error!.code, ERRORS.headerMismatch)
  assert.equal(body(await handleMcp(rpc('tools/list'), modern('tools/call'), server, me)).error!.code, ERRORS.headerMismatch)
  assert.equal(body(await handleMcp(rpc('tools/list', { _meta: { 'io.modelcontextprotocol/protocolVersion': '2025-11-25' } }), modern('tools/list'), server, me)).error!.code, ERRORS.headerMismatch)
  assert.equal(body(await handleMcp(rpc('tools/call', { name: 'echo', arguments: {} }), modern('tools/call', 'refuse'), server, me)).error!.code, ERRORS.headerMismatch)
  assert.equal(body(await handleMcp(rpc('tools/call', { name: 'echo', arguments: {} }), modern('tools/call'), server, me)).error!.code, ERRORS.headerMismatch)
  // A name that isn't plain ASCII travels base64-encoded in the header.
  const encoded = { ...modern('tools/call'), 'mcp-name': `=?base64?${Buffer.from('echo').toString('base64')}?=` }
  assert.equal(body(await handleMcp(rpc('tools/call', { name: 'echo', arguments: { say: 'x' } }), encoded, server, me)).result!.isError, false)
})

test('an unknown protocol version is refused with the versions this server speaks', async () => {
  const a = await handleMcp(rpc('tools/list'), { 'mcp-protocol-version': '1900-01-01' }, server, me)
  assert.equal(a.status, 400)
  assert.equal(body(a).error!.code, ERRORS.unsupportedVersion)
  assert.deepEqual((body(a).error!.data as { supported: string[] }).supported, [MODERN_VERSION, ...LEGACY_VERSIONS])
})

test('server/discover describes the server; an unknown method is 404 in the current revision', async () => {
  const d = body(await handleMcp(rpc('server/discover'), modern('server/discover'), server, me)).result!
  assert.deepEqual(d.supportedVersions, [MODERN_VERSION, ...LEGACY_VERSIONS])
  assert.deepEqual(d.capabilities, { tools: {} })
  assert.equal(d.instructions, 'Be kind.')
  const unknown = await handleMcp(rpc('resources/list'), modern('resources/list'), server, me)
  assert.equal(unknown.status, 404)
  assert.equal(body(unknown).error!.code, ERRORS.methodNotFound)
})

test('a refusal goes back to the model as a tool error; a crash is an internal error that says nothing', async () => {
  const refused = body(await handleMcp(rpc('tools/call', { name: 'refuse' }), {}, server, me)).result!
  assert.equal(refused.isError, true)
  assert.deepEqual(refused.content, [{ type: 'text', text: 'No such roadmap.' }])
  const logged: string[] = []
  const crashed = await handleMcp(rpc('tools/call', { name: 'crash' }), {}, { ...server, onError: (_e, t) => logged.push(t) }, me)
  assert.equal(body(crashed).error!.code, ERRORS.internal)
  assert.ok(!JSON.stringify(crashed.body).includes('hunter2'))
  assert.deepEqual(logged, ['crash'])
  assert.equal(body(await handleMcp(rpc('tools/call', { name: 'publish' }), {}, server, me)).error!.code, ERRORS.invalidParams)
  assert.equal(body(await handleMcp(rpc('tools/call', { name: 'echo', arguments: [1] }), {}, server, me)).error!.code, ERRORS.invalidParams)
})

test('the metadata names this server as the resource and the identity provider as its authorization server', () => {
  const m = resourceMetadata()
  assert.equal(m.resource, mcpResource())
  assert.ok(m.resource.endsWith('/mcp'))
  assert.deepEqual(m.authorization_servers, [issuer()])
  assert.deepEqual(m.bearer_methods_supported, ['header'])
  assert.match(metadataUrl(), /\/\.well-known\/oauth-protected-resource\/mcp$/)
  assert.equal(challenge(), `Bearer resource_metadata="${metadataUrl()}"`)
  assert.equal(challenge('invalid_token'), `Bearer resource_metadata="${metadataUrl()}", error="invalid_token"`)
})

test('a bearer token is read only from a well-formed Authorization header', () => {
  assert.equal(bearerToken('Bearer abc.def-ghi_jkl'), 'abc.def-ghi_jkl')
  assert.equal(bearerToken('bearer abc'), 'abc')
  for (const bad of [undefined, '', 'Basic YTpi', 'Bearer', 'Bearer a b', `Bearer ${'a'.repeat(9000)}`]) assert.equal(bearerToken(bad), null)
})

test('only a token the provider signed for this server, unexpired, is accepted', async () => {
  const { publicKey, privateKey } = await generateKeyPair('ES256')
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'ES256' }
  useKeys(async () => createLocalJWKSet({ keys: [jwk] }))
  const sign = (claims: Record<string, unknown>, key: CryptoKey | Uint8Array = privateKey, alg = 'ES256') =>
    new SignJWT({ typ: 'Bearer', azp: 'https://claude.ai/agent.json', ...claims })
      .setProtectedHeader({ alg, kid: 'k1' })
      .setIssuer(String(claims.iss ?? issuer()))
      .setSubject('user-1')
      .setAudience((claims.aud as string) ?? mcpResource())
      .setIssuedAt()
      .setExpirationTime(String(claims.exp ?? '5m'))
      .sign(key)
  try {
    assert.deepEqual(await verifyAccessToken(await sign({})), { subject: `${issuer()}|user-1`, client: 'https://claude.ai/agent.json' })
    await assert.rejects(verifyAccessToken(await sign({ aud: 'purratrix' })), 'a token for another audience, such as the web client')
    await assert.rejects(verifyAccessToken(await sign({ iss: 'https://evil.example/realms/x' })), 'a token from another issuer')
    await assert.rejects(verifyAccessToken(await sign({ exp: '-1m' })), 'an expired token')
    await assert.rejects(verifyAccessToken(await sign({ typ: 'ID' })), 'an ID token')
    await assert.rejects(verifyAccessToken(await sign({}, new TextEncoder().encode('a shared secret of thirty two by'), 'HS256')), 'a token signed with a shared secret')
    const { privateKey: other } = await generateKeyPair('ES256')
    await assert.rejects(verifyAccessToken(await sign({}, other)), 'a token signed by another key')
  } finally {
    useKeys(null)
  }
})

test('agents get no tool to publish, delete, or change access, and every edit names its roadmap', () => {
  const names = AGENT_TOOLS.map((t) => t.name)
  assert.equal(new Set(names).size, names.length)
  for (const n of names) assert.doesNotMatch(n, /publish|archive|delete|access|role|user/)
  assert.deepEqual(names.slice(0, 3), ['list_roadmaps', 'get_roadmap', 'read_source'])
  assert.deepEqual(names.slice(-2), ['submit_proposal', 'discard_proposal'])
  for (const t of AGENT_TOOLS) {
    assert.equal(t.inputSchema.type, 'object', t.name)
    if (t.name !== 'list_roadmaps') assert.ok((t.inputSchema.required as string[]).includes('roadmap'), t.name)
    assert.equal(t.annotations.readOnlyHint, ['list_roadmaps', 'get_roadmap', 'read_source'].includes(t.name), t.name)
  }
})

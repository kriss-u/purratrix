import assert from 'node:assert/strict'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import test from 'node:test'
import { AiError, OpenAICompatible } from './assistant/llm.ts'

/** A stand-in for a provider on a local port: each request gets the next scripted reply. */
async function stub(replies: ((req: IncomingMessage, body: unknown, res: ServerResponse) => void)[]) {
  const seen: { headers: IncomingMessage['headers']; body: any }[] = []
  const server = createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const body = JSON.parse(raw)
    seen.push({ headers: req.headers, body })
    const reply = replies.shift()
    if (!reply) return res.writeHead(500).end()
    reply(req, body, res)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`
  return { url, seen, close: () => new Promise((r) => server.close(r)) }
}

const json = (res: ServerResponse, status: number, value: unknown, headers: Record<string, string> = {}) =>
  res.writeHead(status, { 'content-type': 'application/json', ...headers }).end(JSON.stringify(value))
const ok = (message: unknown) => (_: IncomingMessage, __: unknown, res: ServerResponse) =>
  json(res, 200, { choices: [{ message, finish_reason: 'stop' }], usage: { prompt_tokens: 12, completion_tokens: 3 } })
const client = (url: string, extra: Partial<ConstructorParameters<typeof OpenAICompatible>[0]> = {}) =>
  new OpenAICompatible({ baseUrl: url, model: 'test-model', jsonMode: true, timeoutMs: 5000, sleep: async () => {}, ...extra })

test('sends the model, messages and key, and reads the answer and token counts', async () => {
  const s = await stub([ok({ content: '{"ok":true}' })])
  try {
    const r = await client(s.url, { apiKey: 'sk-test' }).chat({ messages: [{ role: 'user', content: 'hi' }], json: true, maxTokens: 100 })
    assert.equal(r.content, '{"ok":true}')
    assert.deepEqual(r.usage, { input: 12, output: 3 })
    assert.equal(s.seen[0]!.headers.authorization, 'Bearer sk-test')
    assert.equal(s.seen[0]!.body.model, 'test-model')
    assert.deepEqual(s.seen[0]!.body.response_format, { type: 'json_object' })
  } finally {
    await s.close()
  }
})

test('tool calls go out and come back in the OpenAI shape, whatever form the arguments take', async () => {
  const s = await stub([ok({ content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'add_step', arguments: '{"title":"A"}' } }, { function: { name: 'finish', arguments: { summary: 'x' } } }] })])
  try {
    const r = await client(s.url).chat({
      messages: [
        { role: 'assistant', content: null, toolCalls: [{ id: 'c0', name: 'get_registry', arguments: '{}' }] },
        { role: 'tool', toolCallId: 'c0', content: '{}' },
      ],
      tools: [{ name: 'add_step', description: 'Adds a step', parameters: { type: 'object' } }],
      maxTokens: 100,
    })
    assert.deepEqual(r.toolCalls, [{ id: 'c1', name: 'add_step', arguments: '{"title":"A"}' }, { id: 'call_1', name: 'finish', arguments: '{"summary":"x"}' }])
    const sent = s.seen[0]!.body
    assert.equal(sent.tools[0].type, 'function')
    assert.equal(sent.response_format, undefined)
    assert.equal(sent.messages[0].tool_calls[0].function.name, 'get_registry')
    assert.equal(sent.messages[1].tool_call_id, 'c0')
  } finally {
    await s.close()
  }
})

test('a rate limit or server error is retried, then the answer is used', async () => {
  const s = await stub([(_, __, res) => json(res, 429, { error: 'slow down' }, { 'retry-after': '1' }), (_, __, res) => json(res, 503, {}), ok({ content: 'fine' })])
  try {
    assert.equal((await client(s.url).chat({ messages: [{ role: 'user', content: 'hi' }], maxTokens: 10 })).content, 'fine')
    assert.equal(s.seen.length, 3)
  } finally {
    await s.close()
  }
})

test("errors come back as codes, never with the provider's text", async () => {
  const s = await stub([
    (_, __, res) => json(res, 401, { error: { message: 'invalid key sk-secret-123' } }),
    (_, __, res) => json(res, 429, {}),
    (_, __, res) => json(res, 429, {}),
    (_, __, res) => res.writeHead(200, { 'content-type': 'application/json' }).end('{"nonsense":1}'),
  ])
  try {
    await assert.rejects(client(s.url).chat({ messages: [], maxTokens: 10 }), (e: AiError) => e.code === 'AI_REJECTED' && e.status === 401 && !e.message.includes('sk-secret'))
    await assert.rejects(client(s.url, { retries: 1 }).chat({ messages: [], maxTokens: 10 }), (e: AiError) => e.code === 'AI_RATE_LIMITED')
    await assert.rejects(client(s.url).chat({ messages: [], maxTokens: 10 }), (e: AiError) => e.code === 'AI_BAD_RESPONSE')
  } finally {
    await s.close()
  }
})

test('a server that does not answer in time is a timeout', async () => {
  const s = await stub([() => {}])
  try {
    await assert.rejects(client(s.url, { timeoutMs: 200 }).chat({ messages: [], maxTokens: 10 }), (e: AiError) => e.code === 'AI_TIMEOUT')
  } finally {
    s.close()
  }
})

/** A streamed reply: one server-sent event per chunk, then [DONE]. */
const sse = (chunks: unknown[]) => (_: IncomingMessage, __: unknown, res: ServerResponse) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  for (const c of chunks) res.write(`data: ${JSON.stringify(c)}\n\n`)
  res.end('data: [DONE]\n\n')
}

test('a streamed answer passes its text on as it comes and puts tool calls back together', async () => {
  const s = await stub([
    sse([
      { choices: [{ delta: { content: 'Adding ' } }] },
      { choices: [{ delta: { content: 'a step.' } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'add_step', arguments: '{"after":"s1",' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '"title":"Pay"}' } }] }, finish_reason: 'tool_calls' }] },
      { choices: [], usage: { prompt_tokens: 40, completion_tokens: 9 } },
    ]),
  ])
  try {
    const pieces: string[] = []
    const r = await client(s.url).chat({ messages: [{ role: 'user', content: 'hi' }], maxTokens: 100, tools: [{ name: 'add_step', description: 'x', parameters: {} }], onText: (t) => pieces.push(t) })
    assert.deepEqual(pieces, ['Adding ', 'a step.'])
    assert.equal(r.content, 'Adding a step.')
    assert.deepEqual(r.toolCalls, [{ id: 'c1', name: 'add_step', arguments: '{"after":"s1","title":"Pay"}' }])
    assert.equal(r.finish, 'tool_calls')
    assert.deepEqual(r.usage, { input: 40, output: 9 })
    assert.equal(s.seen[0]!.body.stream, true)
  } finally {
    await s.close()
  }
})

test('Stop ends a request that is still waiting, as AI_CANCELLED', async () => {
  const s = await stub([() => {}])
  try {
    const abort = new AbortController()
    setTimeout(() => abort.abort(), 50)
    await assert.rejects(client(s.url).chat({ messages: [{ role: 'user', content: 'hi' }], maxTokens: 100, onText: () => {}, signal: abort.signal }), (e: unknown) => e instanceof AiError && e.code === 'AI_CANCELLED')
  } finally {
    s.close()
  }
})

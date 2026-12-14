import { z } from 'zod'

/**
 * The one protocol the assistant speaks: OpenAI-style chat completions with tool calls. Gemini, OpenRouter, Ollama, LM Studio and vLLM all offer it, so
 * an install picks a model by URL and name, and no provider SDK is needed.
 *
 * @module
 */

/** A tool the model called, and the arguments it gave. */
export type ToolCall = {
  /** The call's id, which the tool's answer names. */
  id: string
  /** The tool's name. */
  name: string
  /** Its arguments, as the JSON text the model wrote. Untrusted: parse and validate it. */
  arguments: string
}

/** One message of a conversation with the model. */
export type ChatMessage =
  | {
      /** Instructions (`system`), or what the person or the run says (`user`). */
      role: 'system' | 'user'
      /** The text. */
      content: string
    }
  | {
      /** What the model said. */
      role: 'assistant'
      /** Its text, if any. */
      content: string | null
      /** The tools it called. */
      toolCalls?: ToolCall[]
    }
  | {
      /** A tool's answer to a call. */
      role: 'tool'
      /** The call it answers. */
      toolCallId: string
      /** The answer, as JSON text. */
      content: string
    }

/** A tool the model may call, with its arguments as a JSON Schema. */
export type ToolSpec = {
  /** Its name. */
  name: string
  /** What it does, for the model. */
  description: string
  /** Its arguments, as a JSON Schema every OpenAI-compatible server accepts. */
  parameters: Record<string, unknown>
}

/** One request to the model. */
export type ChatRequest = {
  /** The conversation so far, resent whole each time. */
  messages: ChatMessage[]
  /** The tools it may call. */
  tools?: ToolSpec[]
  /** Ask for a JSON object as the answer, where the server supports it. */
  json?: boolean
  /** The most tokens the answer may have. */
  maxTokens: number
  /** Called with each piece of the answer's text as it arrives. When given, the answer is streamed. */
  onText?: (delta: string) => void
  /** Ends the request early: the person pressed Stop. */
  signal?: AbortSignal
}
/** The model's answer to one request. */
export type ChatResult = {
  /** Its text, if any. */
  content: string | null
  /** The tools it called, in order. */
  toolCalls: ToolCall[]
  /** Why it stopped: `stop`, `tool_calls`, `length` (out of tokens) and so on, as the server says. */
  finish: string
  /** Tokens used, as the server reported them or estimated. */
  usage: TokenCount
}

/** Tokens one request used. */
export type TokenCount = {
  /** Tokens sent. */
  input: number
  /** Tokens received. */
  output: number
}

/** A model the assistant can talk to. The server's client and the tests' scripted one both are. */
export interface Provider {
  /** Sends one request and waits for the whole answer. Throws an `AiError` when it can't get one. */
  chat(request: ChatRequest): Promise<ChatResult>
}

/**
 * What can go wrong, as codes the API can pass on. The provider's own error text is never passed on: it can hold the request (and so the sources) or
 * details of the account.
 */
export type AiErrorCode = 'AI_RATE_LIMITED' | 'AI_UNAVAILABLE' | 'AI_REJECTED' | 'AI_BAD_RESPONSE' | 'AI_TIMEOUT' | 'AI_CANCELLED'
/** A request to the model that failed, as a code (see `AiErrorCode`). */
export class AiError extends Error {
  /** What went wrong. */
  code: AiErrorCode
  /** The HTTP status the server answered with, if it answered. */
  status?: number
  constructor(code: AiErrorCode, status?: number) {
    super(code)
    this.code = code
    this.status = status
  }
}

const Answer = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z
            .array(z.object({ id: z.string().optional(), function: z.object({ name: z.string(), arguments: z.union([z.string(), z.record(z.string(), z.unknown())]).nullish() }) }))
            .nullish(),
        }),
        finish_reason: z.string().nullish(),
      }),
    )
    .min(1),
  usage: z.object({ prompt_tokens: z.number().nullish(), completion_tokens: z.number().nullish() }).nullish(),
})

/** A rough token count (four characters a token), for budgets before a request is sent. Providers count their own way; this errs on the high side for English. */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4)

function wire(m: ChatMessage) {
  if (m.role === 'tool') return { role: 'tool', tool_call_id: m.toolCallId, content: m.content }
  if (m.role === 'assistant')
    return { role: 'assistant', content: m.content, ...(m.toolCalls?.length && { tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.arguments } })) }) }
  return m
}

/** How to reach an OpenAI-compatible server (see `env.ts` for where these come from). */
export type ProviderOptions = {
  /** The server's base URL, up to `/v1`. */
  baseUrl: string
  /** The API key, sent as a bearer token; left out for a local server that needs none. */
  apiKey?: string
  /** The model's name, as the server knows it. */
  model: string
  /** Whether to ask for JSON answers with `response_format`, for servers that support it. */
  jsonMode: boolean
  /** How long to wait for an answer, in milliseconds. */
  timeoutMs: number
  /** How many times to retry a rate limit or server error. Defaults to 3. */
  retries?: number
  /** Waits between retries; tests pass one that doesn't. */
  sleep?: (ms: number) => Promise<void>
}

/** A client for any OpenAI-compatible server. Rate limits and server errors are retried a few times with growing waits. */
export class OpenAICompatible implements Provider {
  private options: ProviderOptions
  constructor(options: ProviderOptions) {
    this.options = options
  }

  /** Sends one request, streaming the answer when `request.onText` is given, and retrying rate limits and server errors. */
  async chat(request: ChatRequest): Promise<ChatResult> {
    const { baseUrl, apiKey, model, jsonMode, timeoutMs, retries = 3, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = this.options
    const body = JSON.stringify({
      model,
      messages: request.messages.map(wire),
      max_tokens: request.maxTokens,
      temperature: 0.2,
      ...(request.tools?.length && { tools: request.tools.map((t) => ({ type: 'function', function: t })), tool_choice: 'auto' }),
      ...(request.json && jsonMode && !request.tools?.length && { response_format: { type: 'json_object' } }),
      ...(request.onText && { stream: true }),
    })
    for (let attempt = 0; ; attempt++) {
      let res: Response
      try {
        res = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(apiKey && { authorization: `Bearer ${apiKey}` }) },
          body,
          signal: request.signal ? AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
          redirect: 'error',
        })
      } catch (e) {
        if (request.signal?.aborted) throw new AiError('AI_CANCELLED')
        const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
        if (attempt < retries && !timedOut) {
          await sleep(backoff(attempt))
          continue
        }
        throw new AiError(timedOut ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE')
      }
      if (res.status === 429 || res.status >= 500) {
        await res.body?.cancel()
        if (attempt < retries) {
          await sleep(Math.max(backoff(attempt), retryAfter(res.headers.get('retry-after'))))
          continue
        }
        throw new AiError(res.status === 429 ? 'AI_RATE_LIMITED' : 'AI_UNAVAILABLE', res.status)
      }
      if (!res.ok) {
        await res.body?.cancel()
        throw new AiError('AI_REJECTED', res.status)
      }
      if (request.onText) return readStream(res, request)
      const parsed = Answer.safeParse(await res.json().catch(() => null))
      if (!parsed.success) throw new AiError('AI_BAD_RESPONSE')
      const choice = parsed.data.choices[0]!
      return {
        content: choice.message.content ?? null,
        toolCalls: (choice.message.tool_calls ?? []).map((c, i) => ({
          id: c.id ?? `call_${i}`,
          name: c.function.name,
          arguments: typeof c.function.arguments === 'string' ? c.function.arguments : JSON.stringify(c.function.arguments ?? {}),
        })),
        finish: choice.finish_reason ?? 'stop',
        usage: { input: parsed.data.usage?.prompt_tokens ?? 0, output: parsed.data.usage?.completion_tokens ?? 0 },
      }
    }
  }
}

const Chunk = z.object({
  choices: z
    .array(
      z.object({
        delta: z
          .object({
            content: z.string().nullish(),
            tool_calls: z
              .array(z.object({ index: z.number().optional(), id: z.string().nullish(), function: z.object({ name: z.string().nullish(), arguments: z.string().nullish() }).nullish() }))
              .nullish(),
          })
          .nullish(),
        finish_reason: z.string().nullish(),
      }),
    )
    .nullish(),
  usage: z.object({ prompt_tokens: z.number().nullish(), completion_tokens: z.number().nullish() }).nullish(),
})

/**
 * Reads a streamed answer (server-sent events, one JSON chunk per `data:` line) into the same result a plain answer gives, passing the text on as it
 * comes. Tool calls arrive in pieces by index and are put back together. A server that doesn't report usage when streaming is estimated from the text.
 */
async function readStream(res: Response, request: ChatRequest): Promise<ChatResult> {
  if (!res.body) throw new AiError('AI_BAD_RESPONSE')
  let content = ''
  let finish = 'stop'
  let usage: ChatResult['usage'] | null = null
  const calls: { id?: string; name: string; arguments: string }[] = []
  const decoder = new TextDecoder()
  let buffer = ''
  let done = false
  const take = (line: string) => {
    if (!line.startsWith('data:')) return
    const data = line.slice(5).trim()
    if (data === '[DONE]') return void (done = true)
    let json: unknown
    try {
      json = JSON.parse(data)
    } catch {
      throw new AiError('AI_BAD_RESPONSE')
    }
    const chunk = Chunk.safeParse(json)
    if (!chunk.success) throw new AiError('AI_BAD_RESPONSE')
    if (chunk.data.usage?.prompt_tokens != null) usage = { input: chunk.data.usage.prompt_tokens, output: chunk.data.usage.completion_tokens ?? 0 }
    for (const choice of chunk.data.choices ?? []) {
      if (choice.finish_reason) finish = choice.finish_reason
      const text = choice.delta?.content
      if (text) {
        content += text
        request.onText!(text)
      }
      for (const [i, c] of (choice.delta?.tool_calls ?? []).entries()) {
        const at = c.index ?? i
        const call = (calls[at] ??= { name: '', arguments: '' })
        if (c.id) call.id = c.id
        if (c.function?.name) call.name += c.function.name
        if (c.function?.arguments) call.arguments += c.function.arguments
      }
    }
  }
  try {
    for await (const piece of res.body as unknown as AsyncIterable<Uint8Array>) {
      buffer += decoder.decode(piece, { stream: true })
      let nl: number
      while ((nl = buffer.indexOf('\n')) >= 0) {
        take(buffer.slice(0, nl).replace(/\r$/, ''))
        buffer = buffer.slice(nl + 1)
      }
      if (done) break
    }
    if (buffer.trim()) take(buffer.trim())
  } catch (e) {
    if (e instanceof AiError) throw e
    if (request.signal?.aborted) throw new AiError('AI_CANCELLED')
    throw new AiError(e instanceof Error && e.name === 'TimeoutError' ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE')
  }
  const sent = request.messages.reduce((n, m) => n + estimateTokens(m.content ?? '') + ('toolCalls' in m ? estimateTokens(JSON.stringify(m.toolCalls ?? [])) : 0), 0)
  return {
    content: content || null,
    toolCalls: calls.filter((c) => c?.name).map((c, i) => ({ id: c.id ?? `call_${i}`, name: c.name, arguments: c.arguments || '{}' })),
    finish,
    usage: usage ?? { input: sent, output: estimateTokens(content + calls.map((c) => c?.arguments ?? '').join('')) },
  }
}

const backoff = (attempt: number) => 1000 * 2 ** attempt
/** A server's Retry-After, in seconds, capped so one answer can't stall a run for long. */
function retryAfter(value: string | null): number {
  const seconds = Number(value)
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 30) * 1000 : 0
}

/**
 * A provider for tests: it answers from a script, in order, and keeps every request it was sent. A scripted answer may be a function of the request, to
 * check what was asked.
 */
export class FakeProvider implements Provider {
  /** Every request it was sent, in order, for tests to check. */
  requests: ChatRequest[] = []
  private script: (Partial<ChatResult> | ((r: ChatRequest) => Partial<ChatResult>))[]
  constructor(script: (Partial<ChatResult> | ((r: ChatRequest) => Partial<ChatResult>))[]) {
    this.script = [...script]
  }

  /** Answers with the next scripted answer, streaming its text in small pieces when asked to. */
  async chat(request: ChatRequest): Promise<ChatResult> {
    const { onText: _t, signal: _s, ...data } = request
    this.requests.push(structuredClone(data))
    const next = this.script.shift()
    if (!next) throw new AiError('AI_UNAVAILABLE')
    const r = typeof next === 'function' ? next(request) : next
    if (request.signal?.aborted) throw new AiError('AI_CANCELLED')
    if (request.onText && r.content) for (let i = 0; i < r.content.length; i += 40) request.onText(r.content.slice(i, i + 40))
    return { content: r.content ?? null, toolCalls: r.toolCalls ?? [], finish: r.finish ?? 'stop', usage: r.usage ?? { input: 100, output: 50 } }
  }
}

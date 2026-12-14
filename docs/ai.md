# The authoring assistant

The assistant drafts a roadmap from the documents it's based on: PDFs, Word files, Markdown, plain text and web pages. An editor opens **Assistant** in the roadmap editor, adds sources, and asks for a draft. The model's answer comes back as a **proposal**: the steps, stages and tasks, which source and page each came from, and any attribute, period or kind of deadline the roadmap needs that the site doesn't have yet.

Nothing changes until an editor applies the proposal.
- **Apply to draft** replaces the draft with the proposal. It creates only the configuration the editor ticked, and only if nothing with that key exists yet.
- The assistant never publishes. The draft is published the usual way, and **Discard draft** still goes back to the published version.

## Choosing a model

Purratrix speaks one protocol: OpenAI-style chat completions. Most providers and local servers offer it, so there's no provider SDK and no extra service to run. Set three variables in `.env` and restart the API:

| | `AI_BASE_URL` | `AI_API_KEY` | `AI_MODEL` (an example; see the provider's list) |
|---|---|---|---|
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | your key | `gemini-3.8-flash` |
| OpenRouter | `https://openrouter.ai/api/v1` | your key | any model it lists, such as `meta-llama/llama-3.3-70b-instruct` |
| Ollama on the same machine | `http://localhost:11434/v1` (from Docker: `http://host.docker.internal:11434/v1`) | leave empty | `qwen2.5:14b`, or another model you have pulled |
| LM Studio | `http://localhost:1234/v1` | leave empty | the model loaded in LM Studio |
| vLLM or another compatible server | its `/v1` address | if it needs one | its model name |

`AI_BASE_URL` stops before `/chat/completions`. Without both `AI_BASE_URL` and `AI_MODEL` the assistant is off, and editors don't see the button.

**What to expect.**
- Drafting a roadmap is one request with all the sources in it, and the answer is a few thousand tokens. Small local models (7B to 8B) often miss steps or break the format.
- When a model uses a key the site doesn't have, or answers in the wrong shape, Purratrix sends the problems back once and drops what is still wrong. The proposal's summary lists what was dropped.
- For real documents, a mid-sized hosted model or a 14B+ local model works much better.
- Ollama's default context window is small. Raise it (for example with `OLLAMA_CONTEXT_LENGTH=32768`) or long sources will be cut off by Ollama itself.

**Privacy.** Sources are sent to the model in full.
- Free tiers of hosted models may keep what you send and use it to train models.
- Use a paid key with a no-training agreement, or a local model, for anything internal.
- The API key stays on the server: it's never sent to browsers or written to logs.
- Purratrix sends each request whole and asks no provider to keep a conversation, so nothing is stored for later turns. (Gemini's own Interactions API would store conversations, for 1 day on the free tier and up to 55 on paid; Purratrix doesn't use it.)

## Limits

| Variable | Default | What it limits |
|---|---|---|
| `AI_MAX_CONTEXT_TOKENS` | 100000 | One request, sources included. A run whose sources don't fit is refused before anything is sent, with how far over it is. |
| `AI_MAX_OUTPUT_TOKENS` | 8000 | The longest answer. |
| `AI_MAX_RUNS_PER_DAY` | 50 | Runs started per day (UTC), for the whole site, so the bill has a ceiling. |
| `AI_TIMEOUT_SECONDS` | 300 | How long to wait for one answer. |
| `AI_JSON_MODE` | true | Asks for JSON with `response_format`. Turn it off for a server that refuses the field. |
| `AI_WORKER` | true | Runs are worked through inside the API process. Set it to false and run `pnpm --filter @purratrix/api worker` (or `node src/worker.ts`) to give them a process of their own. |
| `AI_CONCURRENCY` | 1 | Runs worked on at once. |

Each roadmap can have up to 20 sources of up to 20 MB each. A roadmap has one run at a time.

## Who can use it

- Using the assistant needs the `assistant:run` permission and `content:write`. Editors and admins have both.
- To keep the assistant (and its cost) to fewer people, take `assistant:run` out of the editor role in `apps/api/src/auth/rbac.ts`.
- Applying a proposal needs `content:write`.

## How sources are handled

- **Files.** Only the text is kept, page by page, never the original file.
  - A PDF of scanned pages has no text and is refused, because there is no text recognition.
  - A file is read as what its bytes say it is, whatever its name or declared type.
- **Web pages.**
  - Only `http` and `https` addresses on the usual ports.
  - Never an address on the server itself, a private network, or a cloud metadata service. This is checked as the connection is made and again after every redirect, at most three.
- **Untrusted content.** Sources are given to the model as material to read, not instructions. The model's answer is checked against a strict schema before anyone sees it. Text from either is always shown as text, never as markup.
- **Citations** ("from guide.pdf, page 4") are stored beside the draft, not inside the document.

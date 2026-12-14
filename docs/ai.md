---
title: The authoring assistant
---

# The authoring assistant

The assistant helps editors build roadmaps. An editor opens **Assistant** in the roadmap editor and either:
- **Revises the draft:** says what to change ("add the qualifying exam deadline from the handbook, and make the waiver an alternative task"). The assistant changes only that, using the roadmap's sources if it has any.
- **Drafts from sources:** adds the documents the roadmap is based on (PDFs, Word files, Markdown, plain text, web pages) and asks for the whole roadmap.

Either way, the answer comes back as a **proposal**: the steps, stages and tasks, which source and page each came from, and any attribute, period or kind of deadline the roadmap needs that the site doesn't have yet.

While it works, the panel shows what it is doing: the model's own words as it writes them, each edit (and any edit it was refused), and the tokens used so far. **Show on canvas** draws the proposal over the editor as it grows, with added steps ringed in green and changed ones in dashed amber; removals are listed in the panel. **Stop** ends a run within a second or two and keeps what it has done so far for review. If the model times out partway through a revision, its edits so far are kept the same way.

Editors can also work with an AI agent of their own (Claude Code, Claude Desktop, VS Code) instead: its changes come to the same panel as a proposal. See [mcp.md](mcp.md).

Nothing changes until an editor applies the proposal.
- **Apply to draft** puts the proposal in the draft: a revision's changes, or (for a draft from sources) a whole new roadmap in place of the old. It creates only the configuration the editor ticked, and only if nothing with that key exists yet.
- A revision applies only to the draft it was made from. If the draft was edited while the assistant worked, applying is refused, so those edits are never undone; ask again instead.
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
| `AI_MAX_RUN_TOKENS` | 400000 | All the tokens one run may use. A revision calls the model once per round of edits and sends the whole conversation each time, so its cost grows with every round; at this limit the run stops and keeps what it has done. |
| `AI_MAX_TOOL_STEPS` | 25 | Rounds of edits one revision may take. |
| `AI_DRAFT_REVIEW` | true | Checks each draft against its sources once more before offering it: who each step is for, task types, deadlines and citations. It sends the sources again, so a draft costs about twice as much. A review that comes back broken or much shorter is ignored and the first draft is kept. Turn it off to save tokens. |
| `AI_JSON_MODE` | true | Asks for JSON with `response_format`. Turn it off for a server that refuses the field. |
| `AI_WORKER` | true | Runs are worked through inside the API process. Set it to false and run `pnpm --filter @purratrix/api worker` (or `node src/worker.ts`) to give them a process of their own. |
| `AI_CONCURRENCY` | 1 | Runs worked on at once. |
| `AI_RECHECK_CRON` | `0 6 * * *` | When the daily check of web pages runs (cron, UTC), or `off`. See "Keeping roadmaps up to date". |

Each roadmap can have up to 20 sources of up to 20 MB each. A roadmap has one run at a time.

## How a draft works

The model gets the site's configuration (task types with their meanings, attributes with their options, kinds of deadline, periods, with any descriptions admins wrote) and the sources, and answers with an outline: steps in order, each with its tasks, who it is for, its deadline and where it came from. The answer is checked like an author's input; a wrong one is sent back once with what is wrong.

- **Review:** a valid draft is then sent back with a checklist (who each step is for, task types, deadlines, coverage, citations) and the model answers with a corrected outline. A review that comes back broken or with far fewer steps is ignored and the first draft is kept; the summary says so. Set `AI_DRAFT_REVIEW=false` to skip it.
- **Descriptions help:** the model chooses task types, conditions and deadlines from the configuration, so a short description on each kind of deadline, period, schedule and category, and a clear meaning on each node type, make for better drafts.
- **Measuring:** to see how drafts come out on your own sources, run

  ```
  pnpm --filter @purratrix/api draft:eval --roadmap <slug> --compare handbook.pdf rules.docx
  ```

  It drafts twice, without and with the review, and prints for each how many tasks have each type, how many steps and tasks are for some people only, how many steps have a deadline, how many cite a source, and what it proposes. Add `--out draft.json` to keep the outline. Nothing is saved to the site, but each draft spends tokens with the provider.

## How a revision works

The model gets the draft as an outline (steps in order, with ids, stages, conditions, deadlines and tasks, but no positions), the site's configuration and the sources. It changes a working copy through tools: add, move or remove a step; add or remove a task; change a step's or task's text, type, condition or deadline (a kind of deadline, or one that depends on the person, such as "within 2 years of starting"); start or rename a stage; propose an attribute, period or kind of deadline. Then it calls `finish` with a summary.

- **Checked edits:** every edit goes through the same operations an author's would, and is checked. A key the site doesn't have, a citation of a page that doesn't exist, or a route that branches is refused, and the model is told why so it can correct itself.
- **Layout:** new steps are placed by the editor's own layout code without moving the rest of a hand-made layout, which can leave the route around them untidy. Press Format after applying to lay the roadmap out again.
- **What no tool can do:** publish, archive or delete a roadmap, change who can open it, or create configuration.
- **History:** each round sends the whole conversation again; nothing is stored with the provider. The instructions and sources come first and never change, so providers that cache repeated input (Gemini, Ollama) bill or process those again for less.

## Keeping roadmaps up to date

A roadmap whose sources include web pages can have them checked for changes. In the editor's Assistant panel, under the sources, **Keep up to date** sets how often:

- **Every few days:** every N days.
- **Before each deadline:** once in the N days before each of the term's deadlines, so what a page says is fresh when people act on it.

Once a day (`AI_RECHECK_CRON`) the worker fetches the web pages of the roadmaps that are due, with the same guards as adding a page. It compares each page's text with the text it kept; markup that changes on every visit doesn't count. For a roadmap with a changed page, it stores the new text and starts a **re-check**: a revision told which pages changed, and asked to update only what they affect. Its proposal waits in the panel like any other, and the admin's roadmap list shows **Proposal waiting** until someone applies or discards it. Unchanged pages cost nothing, since only a change calls the model.

- **Check now** in the panel does the same at once.
- **A page that can't be fetched** keeps its old text, and the panel marks it "Not read at last check".
- **No run possible:** when today's runs are used up or the assistant is busy with the roadmap, nothing is stored, so the next check finds the change again.
- **Who can change it:** setting the schedule and Check now need `assistant:run`, since a change spends tokens.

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

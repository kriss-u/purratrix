---
title: Connecting your own agent (MCP)
---

# Connecting your own agent (MCP)

Editors can work on roadmaps with an AI agent of their own: Claude Code, Claude Desktop, VS Code, or any other client of the [Model Context Protocol](https://modelcontextprotocol.io). The agent connects to `<your site>/mcp`, signs in as the editor through the site's identity provider, and gets tools to read roadmaps and their sources and to propose changes.

The agent's model does the thinking, and the editor's own subscription or key pays for it. The site spends nothing on a model, and it needs no model configured for this (see [ai.md](ai.md) for the built-in assistant, which does).

Agents work the way the built-in assistant does:
- **Edits become a proposal.** An agent's first edit opens a proposal: a copy of the draft that only that agent changes. The roadmap's **Assistant** panel shows each edit as it happens and can draw the copy on the canvas.
- **A person applies it.** When the agent calls `submit_proposal`, the proposal waits for review, with the agent's summary. The admin roadmap list marks it **Proposal waiting**, and an editor applies it to the draft or discards it.
- **There is no tool for the rest.** An agent cannot publish, delete or archive anything, change who can open a roadmap, manage people, or create configuration. New attributes, periods and kinds of deadline are only proposed, for the editor to tick when applying.

## Setting it up

Agents sign in with OAuth 2.1 through Keycloak. Purratrix is the resource server: it accepts a token only if Keycloak issued it for this site's `/mcp`. Agents register themselves with a **client ID metadata document**, so nobody has to create a client for each one: an agent's client id is the URL of a small JSON file describing it, which Keycloak fetches and checks against a list of trusted domains.

This needs two Keycloak features, `cimd` and `resource-indicators`, which Keycloak 26.8 still marks experimental. With them off, Keycloak won't even start with the agent policy in place, so the policy is added through Keycloak's admin API by a script instead of the realm file. The script works on a realm that is already running.

### In development

`docker-compose.yml` already starts Keycloak with both features.
1. If your Keycloak container is older than that, recreate it: `docker compose up -d keycloak`. Its data volume, with your realm and users, is kept.
2. Add the agent policy to the realm: `pnpm --filter @purratrix/api keycloak:mcp`. The script reads `KC_BOOTSTRAP_ADMIN_PASSWORD`, `PUBLIC_URL` and `OIDC_ISSUER` from `.env`.
3. Set `MCP_ENABLED=true` in `.env`. The API restarts by itself under `pnpm dev`.

The panel then shows the address to connect to: `http://localhost:3000/mcp`.

### In production

Use the overlay, which turns the features on and sets `MCP_ENABLED`:

```sh
docker compose -f docker-compose.prod.yml -f deploy/compose/mcp.yml up -d
docker compose -f docker-compose.prod.yml -f deploy/compose/mcp.yml exec -e KC_BOOTSTRAP_ADMIN_PASSWORD api node src/keycloak-mcp.ts
```

Caddy already routes `/mcp` and `/.well-known/oauth-protected-resource` to the API. Before upgrading Keycloak, read its release notes about `cimd` and `resource-indicators`, because experimental features can change.

### Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `MCP_ENABLED` | `false` | Serves `/mcp` and the OAuth metadata. With it off, both answer 404. |
| `MCP_TRUSTED_DOMAINS` | `claude.ai,localhost,127.0.0.1` | For `keycloak:mcp`: the domains an agent's metadata document and sign-in redirect may be on. Add `vscode.dev,code.visualstudio.com` for VS Code, then run the script again. |
| `KC_ADMIN_URL` | `OIDC_ISSUER` without `/realms/…` | For `keycloak:mcp`: where Keycloak's admin API answers. |

`pnpm --filter @purratrix/api keycloak:mcp --remove` takes the policy out again.

## Connecting an agent

Whoever connects needs a Purratrix account with the editor or admin role. They must also have signed in to the site in a browser at least once, which creates the account. The first time an agent connects, a browser opens on the site's sign-in page, and then a page asking the editor to let the agent work for them.

- **Claude Code:** `claude mcp add --transport http purratrix https://your.site/mcp`, then `/mcp` in Claude Code to sign in.
- **Claude Desktop:** Settings → Connectors → Add custom connector, with `https://your.site/mcp`. Claude connects from Anthropic's servers, so the site must be reachable from the internet.
- **VS Code:** add the server to `.vscode/mcp.json` as `{ "servers": { "purratrix": { "type": "http", "url": "https://your.site/mcp" } } }`. Its domains must be in `MCP_TRUSTED_DOMAINS` (see above).

Clients that register only through dynamic client registration, not metadata documents, are refused. Keycloak can allow anonymous dynamic registration for trusted hosts, but that lets anyone on those hosts register clients, so it is not set up here.

### What an agent can do

| Tool | What it does |
| --- | --- |
| `list_roadmaps` | The roadmaps, with their ids, and whether a proposal is open or waiting on each. |
| `get_roadmap` | The site's configuration (task types, attributes and options, kinds of deadline, periods), the roadmap's steps and tasks with ids, and its sources. It shows the agent's open proposal if there is one, otherwise the draft. |
| `read_source` | A source's text, page by page, up to about 60,000 characters a call. |
| `add_step`, `update_item`, `move_step`, `remove_step`, `set_stage`, `add_task`, `remove_task` | Edits to the proposal, checked exactly as the built-in assistant's edits are. |
| `propose_attribute`, `propose_period`, `propose_deadline_kind` | Proposes configuration the roadmap needs. |
| `submit_proposal` | Puts the proposal up for review, with a summary for the editor. |
| `discard_proposal` | Throws the proposal away. |

Only one proposal is open on a roadmap at a time, and it belongs to the editor whose agent opened it. While it is open, the built-in assistant and other editors' agents wait.

A proposal can close without `submit_proposal`:
- **Stop.** **Stop** in the panel closes it and keeps it for review.
- **Left untouched.** A proposal untouched for two hours is closed the same way, so an agent that went away doesn't hold the roadmap.
- **Draft changed.** A proposal applies only to the draft it started from. If someone edits the draft meanwhile, applying is refused, so their edits are never undone.

## Security

- **Tokens.** Purratrix accepts a token only if all of these hold:
  - Keycloak signed it with an asymmetric key.
  - It is unexpired. The realm's access tokens last five minutes, and the agent refreshes them.
  - Its issuer is `OIDC_ISSUER`.
  - Its audience is exactly this site's `/mcp` (RFC 8707). Keycloak refuses to issue a token for any other resource, so a token Keycloak gave out for something else can't be used here.
- **Where tokens go.** Tokens are read only from the `Authorization` header and are never passed on to anything else. Purratrix stores no agent credentials.
- **Who.** The token's subject must match an existing account. On every request the account is read again and must not be disabled, and it must have both `content:write` and `assistant:run`. Taking away someone's role or disabling them stops their agent at its next call, without waiting for the token to expire.
- **Consent.** Keycloak asks the editor before an agent works for them. Agents are accepted only from `MCP_TRUSTED_DOMAINS`, and only with an `https` metadata document.
- **Requests.**
  - The same Origin check as the rest of the API refuses requests from another site's page.
  - `/mcp` allows 240 requests a minute per client.
  - Each request is one JSON-RPC message, and bodies are limited to 2 MB.
- **What agents send and read.** Arguments are checked with the same schemas as the built-in assistant's tools. Sources are fenced as material, not instructions, the same as for the built-in assistant. An agent's titles and details are untrusted content like any editor's, and are rendered as text.
- **Protocol.** The endpoint speaks MCP 2026-07-28, which is stateless, and 2025-03-26 to 2025-11-25 for older clients. It never creates a protocol session.

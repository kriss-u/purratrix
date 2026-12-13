# Purratrix

Turn any process into a map people can follow. Editors draw a roadmap of steps, groups, deadlines and links; readers browse it, see which steps apply to them and track their progress.

It started as an admissions roadmap for a university and is being generalised for any organisation that needs to encode a process: universities, companies, certification bodies, community groups.

> **Status: pre-1.0, not production ready.** Authentication is a single editor account from the environment plus local reader accounts. SSO, RBAC and the hardened deployment are in progress (see [Project status](#project-status)). Don't expose an install to the internet with sensitive data yet.

## Layout

- `apps/api`: Fastify, GraphQL Yoga, Pothos, Drizzle (Postgres)
- `apps/web`: Next.js, Chakra UI v3, Apollo Client
- `packages/graph-core`: Zod schemas, compiler, SVG renderer
- `deploy/`: nginx config and optional Compose overlays
- `docker-compose.yml`: local database for development
- `docker-compose.prod.yml`: full stack (nginx, web, api, db, backups)

## Local development

Requires Node 22+, pnpm and Docker.

```
cp .env.example .env
pnpm install
pnpm --filter @purratrix/api hash-password   # paste the printed EDITOR_PASSWORD_HASH line into .env
pnpm dev
```

`pnpm dev` starts Postgres in Docker (and waits until it is healthy), applies migrations, then runs four watchers together:

- `api`: the GraphQL API on http://localhost:4000/graphql
- `schema`: re-prints `apps/api/schema.graphql` when the API schema changes
- `codegen`: regenerates `apps/web/src/gql` when the schema or any GraphQL document changes
- `web`: the Next.js app on http://localhost:3000

On the first run, load the node types, connectors and deadline types:

```
pnpm --filter @purratrix/api db:seed
```

Sign in at `/admin/login` with `EDITOR_EMAIL` and the password you hashed. `pnpm dev:down` stops the database; data stays in the Docker volume.

## Editing roadmaps

Open **Roadmaps** in the admin, then **Edit** or **New roadmap**. The editor autosaves a draft about a second after each change. **Publish** runs the publish check and compiles the draft for readers. Steps that are not connected to the route are flagged and need a confirmation to publish.

The canvas draws nodes with the same SVG renderer as the public page (`packages/graph-core`). Styles come from the registry, so a node only stores its type key.

## Deploying with Docker Compose

```
cp .env.example .env    # set strong, unique values
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml run --rm migrate pnpm --filter @purratrix/api db:seed   # once, on a fresh database
```

nginx listens on `${PUBLIC_BIND}:${PUBLIC_PORT}` (default `127.0.0.1:8420`); put a TLS-terminating proxy in front of it. Session cookies are `Secure` by default, so sign-in only works over HTTPS unless `PROD_COOKIE_SECURE=false`. Nightly database dumps go to `./backups` and are kept for 14 days.

To publish through a Cloudflare named tunnel instead of an open port, add the overlay:

```
docker compose -f docker-compose.prod.yml -f deploy/compose/cloudflare-tunnel.yml up -d
```

## Project status

Work in progress on the way to 1.0:

- [x] Rename and cleanup
- [ ] Identity through Keycloak (OIDC; SAML, LDAP and social login brokered by Keycloak), server-side sessions, role-based access control
- [ ] Hardening: rate limits, CSRF protection, security headers, GraphQL depth and cost limits, post-quantum hybrid TLS at the edge
- [ ] Generic domain model with labels each organisation can rename, and editor-defined attributes and cohorts in place of built-in conditions
- [ ] Background jobs (email, publishing, revalidation) and a deployment guide; Kubernetes, AWS and GCP later

## Contributing

See [AGENTS.md](AGENTS.md) for the conventions and checks every change should follow.

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

Originally authored by Krishna Upadhyay.

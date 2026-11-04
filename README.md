# Edu Career Map

Roadmap authoring and public viewing. See `RFC_Implementation_V1_MVP.md` for the design.

## Layout

- `apps/api` Fastify, GraphQL Yoga, Pothos, Drizzle
- `apps/web` Next.js, Chakra UI v3, Apollo Client
- `packages/graph-core` Zod schemas, compiler, SVG renderer
- `deploy/nginx` reverse proxy config
- `docker-compose.yml` local database
- `docker-compose.prod.yml` full stack: nginx, web, api, db, backup

## Local development

```
pnpm install
pnpm run dev
```

`pnpm run dev` starts Postgres in Docker (and waits until it is healthy), applies migrations, then runs four watchers together:

- `api` the GraphQL API on http://localhost:4000/graphql
- `schema` re-prints `apps/api/schema.graphql` when the API schema changes
- `codegen` regenerates `apps/web/src/gql` when the schema or any GraphQL document changes
- `web` the Next.js app on http://localhost:3000

Docker Desktop must be running. Press Ctrl+C to stop all four. `pnpm dev:down` stops the database. Data stays in the Docker volume.

On the first run, load the node types, connectors, degree levels and deadline types (create roadmaps and buckets in the admin):

```
pnpm --filter @ecm/api db:seed
```

Sign in at `/admin/login` with `EDITOR_EMAIL` and the password behind `EDITOR_PASSWORD_HASH` in `.env`. Create the hash with `pnpm --filter @ecm/api hash-password` and paste the printed line into `.env`. Only a salted PBKDF2 hash is stored, never the password.

Single pieces are available as `pnpm dev:db`, `pnpm dev:api`, `pnpm dev:web`, `pnpm dev:schema` and `pnpm dev:codegen`. `pnpm codegen` runs one generation pass. Generated files in `apps/web/src/gql` are committed.

## Editing roadmaps

Sign in at `/admin/login`, open **Roadmaps**, then **Edit** or **New roadmap**. The editor autosaves a draft about a second after each change. **Publish** runs the publish check and compiles the draft for readers. Steps that are not connected to the route are flagged and need a confirmation to publish.

The canvas draws nodes with the same SVG renderer as the public page (`packages/graph-core`). Styles come from the registry, so a node only stores its type key.

## Deploy on the lab machine (HTTP)

```
cp .env.example .env
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml run --rm migrate pnpm --filter @ecm/api db:seed
```

nginx listens on `PUBLIC_PORT` (default 80) and routes `/graphql` to the API and everything else to the web app. The editor account comes from `EDITOR_EMAIL` and `EDITOR_PASSWORD_HASH` in `.env`. Set strong values and a long `SESSION_SECRET`. Nightly database dumps go to `./backups`. Leave `COOKIE_SECURE=false` while serving plain HTTP.

The seed command resets the registry to defaults and replaces the sample roadmap. Run it once on first deploy, not on every deploy.

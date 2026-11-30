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

## Deploy (Cloudflare tunnel)

The hosted site is https://career-map.krishnaupadhyay.com.np. It is served through the named Cloudflare tunnel that `../concession-stand-project` runs. That tunnel's cloudflared container and this stack's nginx share the external Docker network `cloudflare-tunnel`, where nginx has the alias `career-map`. In the Cloudflare dashboard, the tunnel's public hostname `career-map.krishnaupadhyay.com.np` points to `http://career-map:8420`.

```
docker network create cloudflare-tunnel   # once per machine
cp .env.example .env                      # set strong values and a long SESSION_SECRET
docker compose -f docker-compose.prod.yml up -d --build
```

The prod stack has its own Compose project, `edu-career-map-prod`, so its database volume (`edu-career-map-prod_pgdata`) is separate from the one `pnpm dev` uses. On a fresh volume, seed it once with `docker compose -f docker-compose.prod.yml run --rm migrate pnpm --filter @ecm/api db:seed`. The seed resets the registry and replaces the sample roadmap, so don't run it on every deploy.

nginx routes `/graphql` to the API and everything else to the web app. It is also published on `127.0.0.1:${PUBLIC_PORT:-8420}` for local checks. Session cookies are `Secure` by default (`PROD_COOKIE_SECURE=true`), so sign-in only works over https. Set `PROD_COOKIE_SECURE=false` to use the site over plain HTTP. Nightly database dumps go to `./backups`.

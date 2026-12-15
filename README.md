<h1 align="center">
  <img src="apps/web/src/app/icon.svg" alt="" width="96" height="96"><br>
  Purratrix
</h1>

Turn any process into a map people can follow. Editors draw a roadmap of steps, groups, deadlines and links; readers browse it, see which steps apply to them and track their progress.

It started as an admissions roadmap for a university and is being generalised for any organisation that needs to encode a process: universities, companies, certification bodies, community groups.

> **Status: pre-1.0.** Single sign-on, role-based access, a configurable domain model, an authoring assistant and deadline reminders are in place, with a hardened Docker deployment and a Helm chart for Kubernetes, AWS and Google Cloud (see [Project status](#project-status)). Expect breaking changes before 1.0.

## How it fits together

- `apps/api`: Fastify, GraphQL Yoga, Pothos, Drizzle (Postgres). Also the OpenID Connect client and the session store (Valkey).
- `apps/web`: Next.js, Chakra UI v3, Apollo Client
- `packages/graph-core`: Zod schemas, compiler, SVG renderer
- `deploy/`: Caddy, Keycloak realm, Postgres init, optional Compose overlays and the Helm chart
- `docs/`: [deployment](docs/deploy.md), [Kubernetes](docs/kubernetes.md) ([AWS](docs/aws.md), [Google Cloud](docs/gcp.md)), [security model](docs/security.md), the [authoring assistant](docs/ai.md), [connecting your own agent over MCP](docs/mcp.md), [deadline reminders](docs/reminders.md) and [observability](docs/observability.md)

People sign in through Keycloak (bundled) or any OpenID Connect provider. Keycloak can broker SAML, LDAP and social logins. Everyone signed in can personalise and track roadmaps; editors write and publish; admins also manage users.

## Local development

Requires Node 24+, pnpm and Docker.

```
cp .env.example .env      # set at least KC_BOOTSTRAP_ADMIN_PASSWORD and BOOTSTRAP_ADMIN_EMAILS=<your email>
pnpm install
pnpm dev
```

`pnpm dev` starts Postgres, Valkey, Keycloak and Mailpit in Docker (and waits until they are healthy), applies migrations, then runs four watchers together:

- `api`: the GraphQL API on http://localhost:4000/graphql
- `schema`: re-prints `apps/api/schema.graphql` when the API schema changes
- `codegen`: regenerates `apps/web/src/gql` when the schema or any GraphQL document changes
- `web`: the app on http://localhost:3000

On the first run, load the node types, connectors and step statuses every install needs:

```
pnpm --filter @purratrix/api db:seed
```

To try things out with an example, also run `pnpm --filter @purratrix/api db:seed:example`. It sets up Whisker Wood Cat Rescue, a made-up shelter, with four published roadmaps that use every part of Purratrix:

- categories, some marked "coming soon";
- a schedule of adoption drives that both adoption roadmaps inherit from their category;
- steps that change with questions readers answer about their home and other pets;
- a handbook that only people an admin has marked as volunteers can open;
- a bucket of home checks that two roadmaps share.

It only adds what is missing and never changes what is already there, so it can also run on a database that has content of its own: the example's categories and roadmaps appear next to yours. A real install sets up its own categories, schedules and attributes under **Admin** instead.

Then open http://localhost:3000, choose **Create account**, and use the email you put in `BOOTSTRAP_ADMIN_EMAILS`. The verification email arrives in Mailpit at http://localhost:8025. After verifying, you are signed in as an admin. Keycloak's console is at http://localhost:8080/admin. `pnpm dev:down` stops the services; data stays in Docker volumes.

## Editing roadmaps

Open **Roadmaps** in the admin, then **Edit** or **New roadmap**. The editor autosaves a draft about a second after each change. **Publish** runs the publish check and compiles the draft for readers. Steps that are not connected to the route are flagged and need a confirmation to publish.

The canvas draws nodes with the same SVG renderer as the public page (`packages/graph-core`). Styles come from the registry, so a node only stores its type key.

A step's deadline is one of three things:

- **A kind of deadline** (Admin → Schedules): the same date for everyone, taken from the roadmap's term ("applications close Mar 15").
- **A date** picked for that step alone.
- **Depends on the person:** so long after the reader started, or after they finished another step ("within 2 years of starting", "6 months after the
  qualifier"). The map shows the rule. A signed in reader who gives their start date in the step's drawer, or marks the other step done, sees their own
  date on the map and under Key dates.

## Deploying

One server with Docker Compose: Caddy (automatic HTTPS with post-quantum hybrid key exchange), the web app, the API, Keycloak, Postgres, Valkey and nightly backups.

```
cp .env.example .env    # fill in every required value
docker compose -f docker-compose.prod.yml up -d --build
```

The full guide covers TLS options, connecting your organisation's SAML/OIDC/LDAP, backups, upgrades and running behind a load balancer: [docs/deploy.md](docs/deploy.md).

On Kubernetes, the Helm chart in `deploy/helm/purratrix` runs the web app, the API and the migrations against a Postgres, Valkey and sign-in provider you bring: [docs/kubernetes.md](docs/kubernetes.md), with guides for [AWS](docs/aws.md) and [Google Cloud](docs/gcp.md).

## Reference docs

The reference for `graph-core`, the API and the web app is generated from the doc comments in the source, with this README and the guides in `docs/` as its
first pages.

```
pnpm docs:build    # builds the site into build/docs
pnpm docs:check    # fails if any exported symbol has no doc comment
```

`build/docs` is plain static HTML: serve it from any web server or static host, as is. It is not committed.

## Project status

Work in progress on the way to 1.0:

- [x] Rename and cleanup
- [x] Identity through Keycloak or any OIDC provider (SAML, LDAP and social logins brokered by Keycloak), server-side sessions, role-based access control
- [x] Hardening: rate limits, CSRF protection, security headers, GraphQL depth and cost limits, post-quantum hybrid TLS at the edge
- [x] Docker Compose deployment with a guide
- [x] Generic domain model: a category tree in place of college, program and degree level; schedules and admin-defined periods in place of fixed terms; labels each organisation can rename
- [x] Editor-defined attributes and cohorts in place of built-in conditions, including cohorts mapped from the identity provider
- [x] Deadlines that depend on the person: counted from when they started, or from finishing another step
- [x] An authoring assistant that drafts and revises roadmaps from PDFs, Word files and web pages, using any OpenAI-compatible model ([docs/ai.md](docs/ai.md))
- [x] Editors' own AI agents over MCP, signed in through Keycloak with OAuth ([docs/mcp.md](docs/mcp.md))
- [x] Background jobs on BullMQ (Valkey): scheduled re-checks of roadmaps' web pages, and deadline reminders
- [x] Deadline reminders: a time zone for each person, opt-in reminder emails with one-click unsubscribe, and a private calendar feed ([docs/reminders.md](docs/reminders.md))
- [x] A Helm chart for Kubernetes, with guides for AWS (EKS, RDS, ElastiCache) and Google Cloud (GKE, Cloud SQL, Memorystore) ([docs/kubernetes.md](docs/kubernetes.md))
- [x] Observability: OpenTelemetry traces, metrics and logs to any collector, with an optional Grafana stack and dashboard for Docker Compose ([docs/observability.md](docs/observability.md))

## Contributing

Branch from `development` and open pull requests into it, with a Conventional Commits title: [CONTRIBUTING.md](CONTRIBUTING.md) covers branches, versions and releases. [AGENTS.md](AGENTS.md) has the conventions and checks every change should follow.

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

Originally authored by Krishna Upadhyay.

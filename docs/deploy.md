---
title: Deploying Purratrix
---

# Deploying Purratrix

Purratrix runs as a set of containers. This guide covers the Docker Compose stack for one server. For Kubernetes, the [Helm chart](kubernetes.md) runs the same images with the same settings, with guides for [AWS](aws.md) and [Google Cloud](gcp.md).

```
            browser
               │  HTTPS (TLS 1.3, hybrid post-quantum key exchange)
            ┌──▼──┐
            │Caddy│  certificates, routing, security headers
            └┬─┬─┬┘
     /idp/*  │ │ │  /graphql, /auth/*        everything else
  ┌──────────▼┐│┌▼────┐                     ┌────▼──┐
  │ Keycloak  │││ API │◄────────────────────│  web  │  (server-side rendering calls the API)
  └─────┬─────┘│└┬──┬─┘                     └───────┘
        │      │ │  └──────► Valkey (sessions, rate limits)
        └──────┴─▼
            Postgres  (two databases: purratrix, keycloak) ──► nightly backups
```

## Requirements

- A Linux server with Docker Engine 24+ and the Compose plugin. 2 CPUs and 4 GB of RAM suit a few thousand users; Keycloak uses about 1 GB.
- A DNS name pointing at the server, with ports 80 and 443 reachable, if you want a public Let's Encrypt certificate. On a private network, use Caddy's internal CA or your own certificates.
- An SMTP server Keycloak can send mail through (verification, password reset).

## First start

```
git clone https://github.com/<org>/purratrix && cd purratrix
cp .env.example .env
```

Fill in `.env`. Generate every secret with `openssl rand -hex 32`:

| Variable | What it is |
|---|---|
| `SITE_ADDRESS` | The host name people open, such as `roadmaps.example.edu` |
| `TLS_MODE` | An email address for Let's Encrypt, `internal`, or `"/certs/site.crt /certs/site.key"` (mount the files into the caddy service) |
| `POSTGRES_PASSWORD`, `KEYCLOAK_DB_PASSWORD`, `VALKEY_PASSWORD`, `SESSION_SECRET`, `OIDC_CLIENT_SECRET` | Secrets |
| `ID_ENCRYPTION_KEYS` | `1:` followed by `openssl rand -hex 32`. Encrypts ids before clients see them. Back it up with your database: losing or changing it breaks every link |
| `KC_BOOTSTRAP_ADMIN_PASSWORD` | Keycloak's own admin account |
| `BOOTSTRAP_ADMIN_EMAILS` | Your email: you become a Purratrix admin the first time you sign in with it verified |
| `SMTP_*` | Mail for Keycloak |

Then:

```
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml run --rm migrate node src/seed.ts   # once: node types, connectors and statuses
```

Open `https://<SITE_ADDRESS>`, choose **Create account**, verify your email and sign in. You are now an admin. Grant roles to others under **Admin → Users**, or with Keycloak groups.

## Single sign-on with your organisation

Keycloak's admin console is published only on the server's loopback:

```
ssh -L 8090:localhost:8090 you@server
# open http://localhost:8090/idp/admin and sign in with KC_BOOTSTRAP_ADMIN_USERNAME / KC_BOOTSTRAP_ADMIN_PASSWORD
```

In the `purratrix` realm:

- **SAML (Shibboleth, InCommon, ADFS)** or **OIDC (Entra ID, Okta, Google)**: *Identity providers → Add provider*. Turn on *Trust email* only if that provider owns its users' addresses. To skip Keycloak's own login page, send people to `/auth/login?idp=<alias>`.
- **LDAP or Active Directory**: *User federation → Add LDAP provider*.
- **Roles from your directory**: map a directory group to the `purratrix-editors` or `purratrix-admins` group. Purratrix reads the roles at each sign-in.
- **Attributes from your directory** (a department, a cohort): the realm sends each person's group names in a `groups` claim. Under **Admin → Attributes**, set an attribute to *Read from sign-in* with claim `groups`, and give each choice the group name that selects it. Any other claim works the same way once you add a mapper for it; a dotted name such as `org.department` reads inside an object. Purratrix replaces these values at each sign-in, and people cannot change them.
- **Invite only**: set `KC_REGISTRATION_ALLOWED=false` before the first start, or turn off *Realm settings → Login → User registration*.
- **MFA**: *Authentication → Required actions* (TOTP, passkeys), or a conditional OTP flow.

The realm file is imported once, when the realm does not exist yet. Changes you make in the console stay; editing the file later has no effect on an existing realm. A realm imported before the `groups` claim existed needs it added by hand: *Clients → purratrix → Client scopes → purratrix-dedicated → Add mapper → By configuration → Group Membership*, with claim name `groups`, *Full group path* off and *Add to ID token* on.

### Using a different provider instead of Keycloak

Register a confidential OIDC client with redirect URI `https://<SITE_ADDRESS>/auth/callback`, post-logout redirect `https://<SITE_ADDRESS>/`, and optionally back-channel logout `https://<SITE_ADDRESS>/auth/backchannel-logout`. Then set:

```
OIDC_ISSUER=https://login.example.com/...
OIDC_INTERNAL_ISSUER=           # leave empty
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...
OIDC_ROLES_CLAIM=roles          # or none to manage roles only in Purratrix
```

and remove the `keycloak` service and Caddy's `/idp/*` route.

## Monitoring

The API can send traces, metrics and logs to any OpenTelemetry collector, or to a Grafana stack on the same server with `deploy/compose/observability.yml`. See [observability.md](observability.md).

## Upgrading

```
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

Database migrations run automatically (the `migrate` service) before the API starts. Read the release notes first; take a backup before upgrading across a major version.

## Backups and restore

Dumps of both databases land in `BACKUP_DIR` (default `./backups`) every night. Copy them off the server. To restore into a fresh stack:

```
docker compose -f docker-compose.prod.yml up -d db
gunzip -c backups/purratrix-<date>.sql.gz | docker compose -f docker-compose.prod.yml exec -T db psql -U purratrix -d purratrix
gunzip -c backups/keycloak-<date>.sql.gz  | docker compose -f docker-compose.prod.yml exec -T db psql -U purratrix -d keycloak
docker compose -f docker-compose.prod.yml up -d
```

## Behind a load balancer or tunnel

- Set `TRUSTED_PROXIES` to the proxy's addresses so Caddy believes its `X-Forwarded-For`. Leave it at its default otherwise: trusting a range lets anything inside it pick its client address.
- Set `TRUST_PROXY_HOPS=2` so the API counts the extra hop when it works out a client's address for rate limiting.
- Cloudflare named tunnel: `docker compose -f docker-compose.prod.yml -f deploy/compose/cloudflare-tunnel.yml up -d` (see the comments in that file).

## Upgrading an install from before single sign-on

Older versions had one editor account in `.env` and local reader passwords. After upgrading:

1. Give Keycloak its database (the init script only runs on a new volume):
   ```
   docker compose -f docker-compose.prod.yml exec db psql -U <POSTGRES_USER> -c "CREATE ROLE keycloak LOGIN PASSWORD '<KEYCLOAK_DB_PASSWORD>'" -c "CREATE DATABASE keycloak OWNER keycloak"
   ```
2. Readers create their account again in Keycloak with the same email. Once the address is verified, it links to their existing progress. The old password hashes are dropped by migration 0018; they could not be moved to Keycloak.
3. Put the old editor's email in `BOOTSTRAP_ADMIN_EMAILS`.
4. If the database user or Compose project name was different (`ecm`, `edu-career-map-prod`), set `POSTGRES_USER`, `POSTGRES_DB` and `COMPOSE_PROJECT_NAME` to the old values so the existing volume is used.

## Upgrading an install from the university-only versions

Versions before the generic data model knew only colleges, programs, degree levels and fall, spring and summer terms. Migrations 0020 to 0025 move
that data into the new model the first time the new version starts, without changing any roadmap's steps, layout, conditions or anyone's progress:

- Colleges, programs and degree levels become a category tree (college, program, degree level). Roadmaps keep their web addresses, which now start
  with `/roadmaps/`; links to `/programs/...` redirect there.
- Each degree level becomes a schedule with the same deadline rules, set on the categories its roadmaps are in. Fall, spring and summer become
  periods, and each roadmap's term and dates carry over. Manage them under **Admin → Schedules**.
- The residency and GPA questions become attributes with the same keys and wording (**Admin → Attributes**), so every step's condition and every
  reader's answers mean what they did.
- The home page keeps saying "Browse programs", "College" and "Degree"; change these under **Admin → Labels**.
- Links between roadmaps and buckets move out of the documents into tables, so a bucket that anything links to can no longer be deleted.

Take a backup first (see below), as for any upgrade that changes data.


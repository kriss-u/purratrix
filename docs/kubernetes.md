---
title: Kubernetes (Helm)
---

# Running Purratrix on Kubernetes

The Helm chart in [`deploy/helm/purratrix`](../deploy/helm/purratrix/README.md) runs Purratrix itself: the web app, the API and a job that migrates the database. It runs none of the services Purratrix depends on. You bring:

- **Postgres** 16 or later (18 is what the project tests on). A managed database (RDS, Cloud SQL, Azure Database) or an operator such as CloudNativePG. No extensions are needed.
- **Valkey or Redis** 7 or later, a single primary with cluster mode off. It holds sessions, rate limits and the job queue, so give it a password and persistence or a replica.
- **An OpenID Connect provider** with a confidential client for Purratrix: Keycloak (installed with its [operator](https://www.keycloak.org/operator/installation)) or your organisation's own (Entra ID, Okta, Google). See [Sign-in](#sign-in).
- **Images** you build and push to your own registry. Purratrix publishes none. See [Images](#images).
- **Routing**: an Ingress controller or a Gateway API implementation, and a certificate for the site's host.

The guides for [AWS](aws.md) and [GCP](gcp.md) show these pieces on each cloud. To try the chart on a laptop first, see [Trying it on a laptop](#trying-it-on-a-laptop).

```
             browser ──HTTPS──► Ingress or Gateway ─┬─ /graphql /auth /uploads /mcp ... ──► api (Deployment) ──┬──► Postgres
                                                    └─ everything else ─────────────────► web (Deployment) ──┘    Valkey
                                                                                                                   OIDC provider
             helm install / upgrade ──► migrate (Job, runs first) ──► Postgres
```

## Images

Each release publishes both images to GHCR for amd64 and arm64, tagged with its version both as the Git tag names it and without the `v`: `ghcr.io/kriss-u/purratrix-api:v0.2.0` and `:0.2.0`, and the same for `purratrix-web`. `0.2` follows the newest patch of a minor version, and `latest` the newest release. The chart uses them by default, at its own `appVersion`, so a chart from a release tag needs no image settings.

To run images of your own (a change of yours, or a registry your cluster must pull from), build both from the repository root and push them, then set `image.api` and `image.web`:

```
REGISTRY=registry.example.org/purratrix      # ECR, Artifact Registry, GHCR, Harbor...
TAG=$(git describe --tags --always)
docker buildx build --platform linux/amd64 -f apps/api/Dockerfile -t $REGISTRY/api:$TAG --push .
docker buildx build --platform linux/amd64 -f apps/web/Dockerfile -t $REGISTRY/web:$TAG --push .
```

Use `linux/arm64` for Arm nodes (Graviton, Axion), or `linux/amd64,linux/arm64` for both. The web image doesn't depend on any setting, so one build serves every environment. Use a new tag for every build instead of reusing `latest`, so a rollback is `helm rollback`.

## Install

1. **A namespace and the Secret.** The chart never takes secrets as values, because Helm keeps values in the cluster in plain text. Make one Secret with these keys:

   ```
   kubectl create namespace purratrix
   kubectl -n purratrix create secret generic purratrix \
     --from-literal=DATABASE_URL='postgresql://purratrix:<password>@<host>:5432/purratrix?sslmode=verify-full' \
     --from-literal=REDIS_URL='rediss://:<password>@<host>:6379' \
     --from-literal=SESSION_SECRET=$(openssl rand -hex 32) \
     --from-literal=ID_ENCRYPTION_KEYS=1:$(openssl rand -hex 32) \
     --from-literal=OIDC_CLIENT_SECRET='<from your provider>'
   ```

   Add `SMTP_PASSWORD` for reminder emails, `AI_API_KEY` for the authoring assistant, and `OTEL_EXPORTER_OTLP_HEADERS` if your telemetry service wants a key ([observability](observability.md)). Any setting can go here instead of in values if you'd rather keep it out of Git. In production, create the Secret with your usual tool (External Secrets, Sealed Secrets, SOPS) instead of by hand.

   `ID_ENCRYPTION_KEYS` must never change once people use the site: it turns database ids into the public ids in every link. Back it up with the database.

2. **Your values.** A minimal `values.yaml`:

   ```yaml
   publicUrl: https://roadmaps.example.org
   existingSecret: purratrix
   oidc:
     issuer: https://id.example.org/realms/purratrix
   env:
     BOOTSTRAP_ADMIN_EMAILS: you@example.org
     SMTP_HOST: smtp.example.org
     SMTP_FROM: Purratrix <no-reply@example.org>
     SMTP_USER: purratrix
   ingress:
     enabled: true
     className: nginx
     tlsSecretName: roadmaps-tls
   ```

   Every option is described in [`values.yaml`](../deploy/helm/purratrix/values.yaml). `env` takes any plain setting from [`.env.example`](../.env.example). The chart sets the ones that follow from its other values (`PUBLIC_URL`, `COOKIE_SECURE`, `OIDC_*`, `NODE_ENV`), and a schema refuses secret names in `env`.

3. **Install, then load the base data once:**

   ```
   helm install purratrix deploy/helm/purratrix -n purratrix -f values.yaml --wait
   kubectl -n purratrix exec deploy/purratrix-api -- node src/seed.ts
   ```

   The seed adds the node types, connectors and statuses every install needs. It's safe to run again. Sign in with an address from `BOOTSTRAP_ADMIN_EMAILS` to become the first admin.

## Upgrading

```
git fetch --tags && git checkout v<new>
helm upgrade purratrix deploy/helm/purratrix -n purratrix -f values.yaml --wait
```

The chart at a release tag pulls that release's images. With images of your own, add `--set image.api.tag=<new> --set image.web.tag=<new>`.

Before any pod changes, a Helm hook runs the migration job with the new API image. If a migration fails, the upgrade stops and the old pods keep serving. Read its log with `kubectl -n purratrix logs job/purratrix-migrate`. Migrations only add to the schema between releases, so the old API keeps working while the new pods roll out. Take a database snapshot before upgrading across a major version.

`helm rollback` puts the old images back but doesn't undo migrations. That's fine within a release line, where migrations only add.

## Routing

Purratrix needs two backends behind one host, as Caddy does in the Docker deployment. These paths go to the API: `/graphql`, `/auth/…`, `/uploads/…`, `/mcp`, `/.well-known/oauth-protected-resource…`, `/reminders/one-click` and `/calendar/…`. Everything else goes to the web app. The chart writes these rules for you:

- **Ingress** (`ingress.enabled`): works with any controller. Put controller settings in `ingress.annotations`, such as a 21 MB body limit for source uploads (`nginx.ingress.kubernetes.io/proxy-body-size: 21m`) or cert-manager's `cert-manager.io/cluster-issuer`.
- **Gateway API** (`httpRoute.enabled`): attaches an HTTPRoute to your Gateway (`httpRoute.parentRefs`). It adds `Strict-Transport-Security` too.

`/readyz` is never routed: it says whether the database and Valkey answer, and that's for the cluster's probes only.

Set `trustProxyHops` to the number of proxies that add `X-Forwarded-For` in front of the API: 1 for an Ingress controller or a cloud load balancer that sends traffic straight to pods, 2 for a cloud load balancer in front of an Ingress controller. The API uses it to find each client's address for rate limits. A count that's too high lets anyone pick their own address.

The web app sets its own security headers (Content-Security-Policy and the rest). With an Ingress, add HSTS at the controller (ingress-nginx sends it by default once TLS is on).

## Sign-in

Register Purratrix as a confidential OIDC client at your provider:

- **Redirect URI:** `<publicUrl>/auth/callback`
- **Post-logout redirect:** `<publicUrl>/`
- **Back-channel logout (optional):** `<publicUrl>/auth/backchannel-logout`

Put the client secret in the Secret as `OIDC_CLIENT_SECRET`, and set `oidc.issuer` (and `oidc.clientId` if it isn't `purratrix`). For roles from your directory, set `oidc.rolesClaim` to the claim that carries them, or to an empty string to manage roles only in Purratrix. [deploy.md](deploy.md#single-sign-on-with-your-organisation) covers connecting SAML, LDAP and directory groups through Keycloak.

**Keycloak in the same cluster.** Install it with the [Keycloak Operator](https://www.keycloak.org/operator/installation), using a Postgres database of its own. Import [`deploy/keycloak/purratrix-realm.json`](../deploy/keycloak/purratrix-realm.json) with a `KeycloakRealmImport`. The file reads `PUBLIC_URL`, `OIDC_CLIENT_SECRET`, `KC_BACKCHANNEL_LOGOUT_URL` and the `KC_SMTP_*` settings as placeholders, so supply them through the import's `placeholders`. Then either:

- give Keycloak its own host (`id.example.org`) and set `oidc.issuer` to `https://id.example.org/realms/purratrix`; or
- serve it under the site's host at `/idp`: set Keycloak's `http-relative-path` to `/idp`, add `{ path: /idp, service: <keycloak service>, port: 8080 }` to `ingress.extraPaths`, and keep the admin console off the public host.

In both cases, set `oidc.internalIssuer` to Keycloak's in-cluster address, such as `http://keycloak-service:8080/idp/realms/purratrix`, so the API doesn't leave the cluster to reach it. Turn on Keycloak's `hostname-backchannel-dynamic` so tokens still name the public issuer.

## Options worth knowing

- **Authoring assistant in its own pods:** `worker.enabled: true` moves queued assistant runs out of the API pods (see [ai.md](ai.md)). Reminders and other scheduled jobs stay in the API, which runs them once across all replicas.
- **Cloud identity:** create the ServiceAccount yourself, bind it to a cloud role (EKS Pod Identity, GKE Workload Identity), and set `serviceAccount.create: false` and `serviceAccount.name`. The migration job runs before the chart's own resources exist, so it can only use an account you made.
- **Files and helpers for your database:** `extraVolumes` and `extraVolumeMounts` add files, such as a CA bundle, to the API, worker and migration pods. `sidecars` runs helpers beside them, such as the Cloud SQL Auth Proxy, as native sidecars, so the migration job still finishes. The [GCP](gcp.md) and [AWS](aws.md) guides use both.
- **NetworkPolicy:** `networkPolicy.enabled` with `networkPolicy.ingressFrom` set to your Ingress controller's or Gateway's namespace. Only those peers then reach the pods, and only the web pods reach the API.
- **Scaling:** both Deployments are stateless, so scale `api.replicas` and `web.replicas` freely or add a HorizontalPodAutoscaler. With two or more replicas, a PodDisruptionBudget keeps one of each running during node maintenance.

Every pod runs as a non-root user with a read-only root filesystem, no capabilities and the runtime's default seccomp profile, and no Kubernetes API token. Writable space is only in `emptyDir` volumes. The chart passes the Pod Security Standards' `restricted` profile.

## Trying it on a laptop

[`deploy/helm/examples/kind`](../deploy/helm/examples/kind/values.yaml) runs everything on a one-node [kind](https://kind.sigs.k8s.io/) cluster at `http://localhost:8888`. It uses small, throwaway manifests for Postgres, Valkey, a development-mode Keycloak and Mailpit. It's for trying things out: no TLS, nothing you'd keep. You need Docker, `kind`, `kubectl`, `helm` and `openssl`.

```
X=deploy/helm/examples/kind
docker build -t purratrix-api:local -f apps/api/Dockerfile .
docker build -t purratrix-web:local -f apps/web/Dockerfile .
kind create cluster --config $X/cluster.yaml
kind load docker-image --name purratrix purratrix-api:local purratrix-web:local

helm repo add traefik https://traefik.github.io/charts
helm install traefik traefik/traefik -n traefik --create-namespace -f $X/traefik-values.yaml --wait

kubectl create namespace purratrix
PG=$(openssl rand -hex 24) VK=$(openssl rand -hex 24) OCS=$(openssl rand -hex 24)
kubectl -n purratrix create secret generic purratrix-deps --from-literal=POSTGRES_PASSWORD=$PG \
  --from-literal=VALKEY_PASSWORD=$VK --from-literal=OIDC_CLIENT_SECRET=$OCS \
  --from-literal=KC_BOOTSTRAP_ADMIN_PASSWORD=$(openssl rand -hex 24)
kubectl -n purratrix create secret generic purratrix \
  --from-literal=DATABASE_URL=postgresql://purratrix:$PG@postgres:5432/purratrix \
  --from-literal=REDIS_URL=redis://:$VK@valkey:6379 \
  --from-literal=SESSION_SECRET=$(openssl rand -hex 32) \
  --from-literal=ID_ENCRYPTION_KEYS=1:$(openssl rand -hex 32) \
  --from-literal=OIDC_CLIENT_SECRET=$OCS
kubectl -n purratrix create configmap purratrix-realm --from-file=purratrix-realm.json=deploy/keycloak/purratrix-realm.json
kubectl -n purratrix apply -f $X/dependencies.yaml
kubectl -n purratrix rollout status deploy/keycloak --timeout=5m

helm install purratrix deploy/helm/purratrix -n purratrix -f $X/values.yaml --set env.BOOTSTRAP_ADMIN_EMAILS=you@example.org --wait
kubectl -n purratrix exec deploy/purratrix-api -- node src/seed.ts
```

Open `http://localhost:8888`, choose **Sign up**, and register with the address you gave `BOOTSTRAP_ADMIN_EMAILS`. The verification email, and any reminders later, land in Mailpit at `http://localhost:8888/mailpit`. `kind delete cluster --name purratrix` removes everything.

---
title: Google Cloud
---

# Running Purratrix on Google Cloud

This guide runs the [Helm chart](kubernetes.md) on GKE, with Google Cloud services for everything Purratrix depends on:

| Purratrix needs | On Google Cloud |
| --- | --- |
| A cluster | GKE Autopilot, which runs and secures the nodes for you |
| Images | Artifact Registry |
| Postgres | Cloud SQL for PostgreSQL 18, reached through the Cloud SQL Auth Proxy |
| Valkey or Redis | Memorystore for Redis, Standard tier, with AUTH and in-transit encryption |
| A load balancer and certificate | A GKE Gateway (global external Application Load Balancer) with a Google-managed certificate |
| Mail (optional) | Any SMTP relay on port 587: your organisation's, SendGrid, Mailgun. Google Cloud has no SMTP service of its own. |
| Sign-in | Your organisation's OIDC provider, or Keycloak through its operator ([kubernetes.md](kubernetes.md#sign-in)) |

> This guide was checked against the chart and Google Cloud's documentation. It hasn't been run end to end on a Google Cloud project. The chart's sidecar and CA options were tested on a local cluster. If a step doesn't match what you see, please open an issue.

```
PROJECT=$(gcloud config get-value project)
PROJECT_NUMBER=$(gcloud projects describe $PROJECT --format='value(projectNumber)')
REGION=europe-west1
REGISTRY=$REGION-docker.pkg.dev/$PROJECT/purratrix
```

## 1. Images in Artifact Registry

Skip this step to use the images each release publishes on GHCR, which the chart pulls by default ([images](kubernetes.md#images)), and leave `image` out of the values below. Mirror them into your own registry when nodes can't reach GHCR or you'd rather not depend on it:

```
gcloud artifacts repositories create purratrix --repository-format=docker --location=$REGION
gcloud auth configure-docker $REGION-docker.pkg.dev

TAG=$(git describe --tags --always)
docker buildx build --platform linux/amd64 -f apps/api/Dockerfile -t $REGISTRY/api:$TAG --push .
docker buildx build --platform linux/amd64 -f apps/web/Dockerfile -t $REGISTRY/web:$TAG --push .
```

Autopilot nodes pull from Artifact Registry in the same project. If pulls are refused, grant the nodes' service account `roles/artifactregistry.reader` on the repository.

## 2. The cluster

```
gcloud container clusters create-auto purratrix --region $REGION
gcloud container clusters get-credentials purratrix --region $REGION
kubectl create namespace purratrix
```

Autopilot clusters have Workload Identity Federation and the Gateway API turned on.

## 3. Postgres on Cloud SQL

Create a Cloud SQL for PostgreSQL 18 instance with a private IP in the cluster's VPC (high availability for production), a database `purratrix` and a user `purratrix`:

```
gcloud sql instances create purratrix --region $REGION --database-version POSTGRES_18 --tier db-custom-1-3840 \
  --network default --no-assign-ip --availability-type REGIONAL
gcloud sql databases create purratrix --instance purratrix
gcloud sql users create purratrix --instance purratrix --password '<password>'
```

A private IP needs [private services access](https://cloud.google.com/sql/docs/postgres/configure-private-services-access) on the network first.

The pods reach it through the [Cloud SQL Auth Proxy](https://cloud.google.com/sql/docs/postgres/connect-kubernetes-engine), running beside the API, the worker and the migration job. The proxy encrypts the connection and authorizes it with the pods' identity, so the app connects to `127.0.0.1` without TLS of its own. The chart runs it as a native sidecar, so the migration job still finishes.

Give the pods an identity that may connect. The migration job runs before the chart makes anything, so create the ServiceAccount yourself:

```
kubectl -n purratrix create serviceaccount purratrix
gcloud projects add-iam-policy-binding $PROJECT --role roles/cloudsql.client \
  --member "principal://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$PROJECT.svc.id.goog/subject/ns/purratrix/sa/purratrix"
```

The connection string points at the proxy:

```
postgresql://purratrix:<password>@127.0.0.1:5432/purratrix
```

## 4. Redis on Memorystore

Create a Memorystore for Redis instance, **Standard tier** (a replica with automatic failover), Redis 7.2, on the cluster's network, with AUTH and in-transit encryption:

```
gcloud redis instances create purratrix --region $REGION --tier standard --size 1 --redis-version redis_7_2 \
  --network default --enable-auth --transit-encryption-mode server-authentication
gcloud redis instances get-auth-string purratrix --region $REGION
gcloud redis instances describe purratrix --region $REGION --format 'value(host)'
gcloud redis instances describe purratrix --region $REGION --format 'value(serverCaCerts[].cert)' > memorystore-ca.pem
kubectl -n purratrix create configmap memorystore-ca --from-file=memorystore-ca.pem
```

With in-transit encryption, Memorystore listens on port 6378, and its certificate comes from the instance's own CA. That's why the pods get `memorystore-ca.pem`. Purratrix needs a single primary. Memorystore for Redis Cluster and Memorystore for Valkey shard keys in a way it doesn't support.

```
rediss://:<auth-string>@<host>:6378
```

## 5. The Secret

```
kubectl -n purratrix create secret generic purratrix \
  --from-literal=DATABASE_URL='postgresql://purratrix:<password>@127.0.0.1:5432/purratrix' \
  --from-literal=REDIS_URL='rediss://:<auth-string>@<host>:6378' \
  --from-literal=SESSION_SECRET=$(openssl rand -hex 32) \
  --from-literal=ID_ENCRYPTION_KEYS=1:$(openssl rand -hex 32) \
  --from-literal=OIDC_CLIENT_SECRET='<from your provider>'
```

To keep these in Secret Manager instead, use the [External Secrets Operator](https://external-secrets.io/) to build the same Secret from it.

## 6. The Gateway and certificate

Reserve a global address and point your host at it, then make a Gateway with a Google-managed certificate:

```
gcloud compute addresses create purratrix --global
gcloud compute addresses describe purratrix --global --format 'value(address)'   # your host's A record
gcloud certificate-manager certificates create purratrix --domains roadmaps.example.org
gcloud certificate-manager maps create purratrix
gcloud certificate-manager maps entries create purratrix --map purratrix --certificates purratrix --hostname roadmaps.example.org
```

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: public
  namespace: purratrix
  annotations:
    networking.gke.io/certmap: purratrix
spec:
  gatewayClassName: gke-l7-global-external-managed
  listeners:
    - name: https
      protocol: HTTPS
      port: 443
  addresses:
    - type: NamedAddress
      value: purratrix
---
# The load balancer checks each service on /healthz; its default, /, is a 404 on the API.
apiVersion: networking.gke.io/v1
kind: HealthCheckPolicy
metadata:
  name: purratrix-api
  namespace: purratrix
spec:
  default:
    config:
      type: HTTP
      httpHealthCheck:
        requestPath: /healthz
  targetRef:
    group: ""
    kind: Service
    name: purratrix-api
---
apiVersion: networking.gke.io/v1
kind: HealthCheckPolicy
metadata:
  name: purratrix-web
  namespace: purratrix
spec:
  default:
    config:
      type: HTTP
      httpHealthCheck:
        requestPath: /healthz
  targetRef:
    group: ""
    kind: Service
    name: purratrix-web
```

This listens on HTTPS only. To redirect plain HTTP, add an HTTP listener and an HTTPRoute with a `RequestRedirect` filter ([Google's guide](https://cloud.google.com/kubernetes-engine/docs/how-to/http-redirect)).

## 7. Install

```yaml
publicUrl: https://roadmaps.example.org
existingSecret: purratrix
image:
  api: { repository: europe-west1-docker.pkg.dev/<project>/purratrix/api, tag: "<tag>" }
  web: { repository: europe-west1-docker.pkg.dev/<project>/purratrix/web, tag: "<tag>" }
oidc:
  issuer: https://id.example.org/realms/purratrix
# Google's load balancer adds two X-Forwarded-For entries: the client's address and its own.
trustProxyHops: 2
env:
  BOOTSTRAP_ADMIN_EMAILS: you@example.org
  NODE_EXTRA_CA_CERTS: /etc/memorystore-ca/memorystore-ca.pem
serviceAccount:
  create: false
  name: purratrix
sidecars:
  - name: cloud-sql-proxy
    # Pin the current 2.x release.
    image: gcr.io/cloud-sql-connectors/cloud-sql-proxy:2
    args: ["--private-ip", "--port=5432", "--structured-logs", "<project>:europe-west1:purratrix"]
    securityContext:
      allowPrivilegeEscalation: false
      readOnlyRootFilesystem: true
      capabilities: { drop: [ALL] }
    resources:
      requests: { cpu: 50m, memory: 64Mi }
extraVolumes:
  - { name: memorystore-ca, configMap: { name: memorystore-ca } }
extraVolumeMounts:
  - { name: memorystore-ca, mountPath: /etc/memorystore-ca, readOnly: true }
httpRoute:
  enabled: true
  parentRefs:
    - { name: public, namespace: purratrix, sectionName: https }
```

```
helm install purratrix deploy/helm/purratrix -n purratrix -f values.yaml --wait
kubectl -n purratrix exec deploy/purratrix-api -- node src/seed.ts
```

The certificate becomes active once DNS points at the address, which can take a while. Then register `https://roadmaps.example.org/auth/callback` with your sign-in provider. The chart's HTTPRoute adds `Strict-Transport-Security` to every response.

If the proxy logs that it can't find credentials, set `serviceAccount.automount: true`. Some Workload Identity setups need the token in the pod.

## Running it

- **Upgrades:** run `helm upgrade` from the new release tag (with your own images, push them with a new tag and pass it). The migration job runs first ([kubernetes.md](kubernetes.md#upgrading)).
- **Backups:** Cloud SQL automated backups with point-in-time recovery, and an on-demand backup before each major upgrade. Back up `ID_ENCRYPTION_KEYS` with them: a restored database is no use without it.
- **Logs:** the pods log JSON to stdout, which Cloud Logging collects and parses on its own.
- **Cost:** Autopilot bills for what the pods request. A small install needs about 1.5 vCPU across the pods, a 1 vCPU Cloud SQL instance, a 1 GB Memorystore Standard instance and one load balancer.

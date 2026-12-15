---
title: AWS
---

# Running Purratrix on AWS

This guide runs the [Helm chart](kubernetes.md) on Amazon EKS, with AWS services for everything Purratrix depends on:

| Purratrix needs | On AWS |
| --- | --- |
| A cluster | EKS with Auto Mode, which runs nodes, load balancing and storage for you |
| Images | Elastic Container Registry (ECR) |
| Postgres | RDS for PostgreSQL 18 |
| Valkey | ElastiCache for Valkey, node-based with cluster mode off |
| A load balancer and certificate | An Application Load Balancer from an Ingress, with a certificate from ACM |
| Mail (optional) | SES over SMTP |
| Sign-in | Your organisation's OIDC provider, or Keycloak through its operator ([kubernetes.md](kubernetes.md#sign-in)) |

Keep everything in one region and one VPC. RDS and ElastiCache go in the cluster's private subnets, with security groups that let only the cluster's nodes connect.

> This guide was checked against the chart and AWS's documentation. It hasn't been run end to end on an AWS account. The TLS setup for RDS was tested against a Postgres with a private CA. If a step doesn't match what you see, please open an issue.

```
REGION=eu-west-1
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGISTRY=$ACCOUNT.dkr.ecr.$REGION.amazonaws.com
```

## 1. Images in ECR

Skip this step to use the images each release publishes on GHCR, which the chart pulls by default ([images](kubernetes.md#images)), and leave `image` out of the values below. Mirror them into your own registry when nodes can't reach GHCR or you'd rather not depend on it:

```
aws ecr create-repository --region $REGION --repository-name purratrix/api --image-tag-mutability IMMUTABLE
aws ecr create-repository --region $REGION --repository-name purratrix/web --image-tag-mutability IMMUTABLE
aws ecr get-login-password --region $REGION | docker login --username AWS --password-stdin $REGISTRY

TAG=$(git describe --tags --always)
docker buildx build --platform linux/arm64 -f apps/api/Dockerfile -t $REGISTRY/purratrix/api:$TAG --push .
docker buildx build --platform linux/arm64 -f apps/web/Dockerfile -t $REGISTRY/purratrix/web:$TAG --push .
```

`linux/arm64` suits Graviton nodes, which Auto Mode picks when they're cheaper. Build `linux/amd64,linux/arm64` if your node pools allow both. EKS nodes pull from ECR in the same account without an image pull secret.

## 2. The cluster

```
eksctl create cluster --name purratrix --region $REGION --enable-auto-mode
```

Auto Mode includes a load balancer controller, but it needs an IngressClass to use it:

```yaml
apiVersion: eks.amazonaws.com/v1
kind: IngressClassParams
metadata:
  name: alb
spec:
  scheme: internet-facing
---
apiVersion: networking.k8s.io/v1
kind: IngressClass
metadata:
  name: alb
spec:
  controller: eks.amazonaws.com/alb
  parameters:
    apiGroup: eks.amazonaws.com
    kind: IngressClassParams
    name: alb
```

On a cluster without Auto Mode, install the [AWS Load Balancer Controller](https://docs.aws.amazon.com/eks/latest/userguide/aws-load-balancer-controller.html) instead. It creates an IngressClass named `alb` too, and the annotations below work the same.

## 3. Postgres on RDS

Create an RDS for PostgreSQL 18 instance (Multi-AZ for production) in the cluster's VPC, with a database `purratrix`, no public access, and a security group that allows port 5432 from the cluster's security group. RDS requires TLS by default. Purratrix verifies the server's certificate, so give the pods Amazon's CA bundle:

```
kubectl create namespace purratrix
curl -sSLo global-bundle.pem https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem
kubectl -n purratrix create configmap rds-ca --from-file=global-bundle.pem
```

The connection string ends in `?sslmode=verify-full`:

```
postgresql://purratrix:<password>@<instance>.<id>.<region>.rds.amazonaws.com:5432/purratrix?sslmode=verify-full
```

## 4. Valkey on ElastiCache

Create an ElastiCache for **Valkey** cluster, node-based (not serverless), with **cluster mode disabled**, a replica in another zone, encryption in transit, and an AUTH token. Put it in the cluster's private subnets, with a security group that allows port 6379 from the cluster. Purratrix's queue and sessions need a single primary: serverless and cluster-mode caches shard keys in a way it doesn't support.

ElastiCache's certificates come from Amazon's public CA, which Node already trusts. Use the primary endpoint:

```
rediss://:<auth-token>@master.<name>.<id>.<region>.cache.amazonaws.com:6379
```

## 5. Mail with SES (optional)

For reminder emails, verify your domain in SES, request production access, and create SMTP credentials. Then set `SMTP_HOST=email-smtp.<region>.amazonaws.com`, `SMTP_PORT=587` and `SMTP_USER` in values, and put `SMTP_PASSWORD` in the Secret.

## 6. The Secret

```
kubectl -n purratrix create secret generic purratrix \
  --from-literal=DATABASE_URL='postgresql://...?sslmode=verify-full' \
  --from-literal=REDIS_URL='rediss://:...@master....:6379' \
  --from-literal=SESSION_SECRET=$(openssl rand -hex 32) \
  --from-literal=ID_ENCRYPTION_KEYS=1:$(openssl rand -hex 32) \
  --from-literal=OIDC_CLIENT_SECRET='<from your provider>' \
  --from-literal=SMTP_PASSWORD='<SES SMTP password>'
```

To keep these in Secrets Manager instead, use the [External Secrets Operator](https://external-secrets.io/) to build the same Secret from it.

## 7. Install

Request a certificate for your host in ACM (DNS validation). Then use these values:

```yaml
publicUrl: https://roadmaps.example.org
existingSecret: purratrix
image:
  api: { repository: <account>.dkr.ecr.<region>.amazonaws.com/purratrix/api, tag: "<tag>" }
  web: { repository: <account>.dkr.ecr.<region>.amazonaws.com/purratrix/web, tag: "<tag>" }
oidc:
  issuer: https://id.example.org/realms/purratrix
# The ALB sends traffic straight to the pods and adds one X-Forwarded-For entry.
trustProxyHops: 1
env:
  BOOTSTRAP_ADMIN_EMAILS: you@example.org
  NODE_EXTRA_CA_CERTS: /etc/rds-ca/global-bundle.pem
  SMTP_HOST: email-smtp.eu-west-1.amazonaws.com
  SMTP_USER: <SES SMTP user>
  SMTP_FROM: Purratrix <no-reply@example.org>
extraVolumes:
  - { name: rds-ca, configMap: { name: rds-ca } }
extraVolumeMounts:
  - { name: rds-ca, mountPath: /etc/rds-ca, readOnly: true }
ingress:
  enabled: true
  className: alb
  annotations:
    alb.ingress.kubernetes.io/target-type: ip
    alb.ingress.kubernetes.io/certificate-arn: arn:aws:acm:<region>:<account>:certificate/<id>
    alb.ingress.kubernetes.io/listen-ports: '[{"HTTP": 80}, {"HTTPS": 443}]'
    alb.ingress.kubernetes.io/ssl-redirect: "443"
    alb.ingress.kubernetes.io/ssl-policy: ELBSecurityPolicy-TLS13-1-2-2021-06
    # Both the web app and the API answer here. The default, /, is a 404 on the API, so its pods would never get traffic.
    alb.ingress.kubernetes.io/healthcheck-path: /healthz
```

```
helm install purratrix deploy/helm/purratrix -n purratrix -f values.yaml --wait
kubectl -n purratrix exec deploy/purratrix-api -- node src/seed.ts
kubectl -n purratrix get ingress purratrix     # the ALB's DNS name
```

Point your host at the ALB's DNS name: a Route 53 alias record, or a CNAME at another DNS provider. Then register `https://roadmaps.example.org/auth/callback` with your sign-in provider.

The ALB doesn't add `Strict-Transport-Security` on its own. Once HTTPS works, turn it on with the HTTPS listener's `routing.http.response.strict_transport_security.header_value` attribute, or put CloudFront in front.

## Running it

- **Upgrades:** run `helm upgrade` from the new release tag (with your own images, push them with a new tag and pass it). The migration job runs first ([kubernetes.md](kubernetes.md#upgrading)).
- **Backups:** RDS automated backups with point-in-time recovery, and a snapshot before each major upgrade. Back up `ID_ENCRYPTION_KEYS` with them: a restored database is no use without it.
- **Logs:** the pods log JSON to stdout. Auto Mode can send them to CloudWatch through the Container Insights add-on.
- **Cost:** for a small install, expect roughly two small nodes, a `db.t4g.small` Multi-AZ RDS instance, two `cache.t4g.micro` Valkey nodes and one ALB.

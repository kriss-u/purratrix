# Purratrix Helm chart

Runs Purratrix's web app, API and database migrations on Kubernetes, against a Postgres, a Valkey (or Redis) and an OpenID Connect provider you
run. There are no public images: build and push your own first.

- Guide: [docs/kubernetes.md](../../../docs/kubernetes.md), with [AWS](../../../docs/aws.md) and [Google Cloud](../../../docs/gcp.md)
- Every option: [values.yaml](values.yaml)
- Trying it on a laptop with kind: [../examples/kind](../examples/kind)

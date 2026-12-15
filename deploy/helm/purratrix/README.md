# Purratrix Helm chart

Runs Purratrix's web app, API and database migrations on Kubernetes, against a Postgres, a Valkey (or Redis) and an OpenID Connect provider you
run. It uses the images each release publishes to GHCR, at the chart's `appVersion`, unless you name your own.

- Guide: [docs/kubernetes.md](../../../docs/kubernetes.md), with [AWS](../../../docs/aws.md) and [Google Cloud](../../../docs/gcp.md)
- Every option: [values.yaml](values.yaml)
- Trying it on a laptop with kind: [../examples/kind](../examples/kind)

---
title: Observability
---

# Observability

The API and the worker can send traces, metrics and logs over OpenTelemetry's protocol (OTLP), so any collector or service that speaks it can show what the site is doing: Grafana, Honeycomb, Datadog, New Relic, Google Cloud, AWS (through the ADOT collector), or a collector of your own.

It is off by default. Nothing is patched, started or sent until `OTEL_EXPORTER_OTLP_ENDPOINT` is set.

## What is sent

**Traces.** One for each request, holding:
- the Fastify route and its hooks;
- a span for each GraphQL operation, named after it (`query AdminUsers`);
- each SQL statement and Valkey command made along the way;
- calls out to the identity provider and the model provider.

Background jobs trace too: adding a job and working on it are linked, so an assistant run can be followed back to the request that started it. Health probes (`/healthz`, `/readyz`) are left out.

**Metrics.**

| Metric | What it counts |
| --- | --- |
| `http.server.request.duration` | Requests, by route template, method and status |
| `db.client.operation.duration` | Postgres statements, by kind (`SELECT`, `UPDATE` and so on) |
| `purratrix.queue.jobs` | Jobs in the `assistant` and `reminders` queues, by state |
| `bullmq.jobs.completed`, `bullmq.jobs.failed`, `bullmq.job.duration` | Background jobs as they end |
| `purratrix.reminders.emails` | Reminder emails, `sent` or `failed` |
| `purratrix.assistant.runs` | Assistant runs as they end, by `kind` and `outcome` |
| `purratrix.assistant.tokens` | Model tokens, by `direction` (`input`, `output`) |
| `purratrix.auth.signins` | Sign-ins, by `outcome` (`ok`, or why not: `expired`, `cancelled`, `provider`, `disabled` and so on) |
| `nodejs.eventloop.*`, `v8js.*` | The process: event loop delay and use, memory, garbage collection |

**Logs.** The API's log lines, each with the trace and span it was written in, so a log line links to its trace and back. The worker logs to its console only.

The service is named `purratrix-api` or `purratrix-worker` unless `OTEL_SERVICE_NAME` says otherwise.

## What is never sent

- **Tokens in addresses.** Calendar feed and unsubscribe addresses are scrubbed, in spans and routes as in the logs. Routes are recorded as templates (`/calendar/:file`), never as the address that was asked for.
- **Valkey arguments.** Commands are recorded by name only (`get`, `evalsha`), because keys hold session ids.
- **SQL values.** Statements are recorded with their placeholders (`where "id" = $1`), never the values.
- **What people send.** No request or response body, header, cookie or GraphQL variable is recorded. A GraphQL error is recorded by its code, not its message.
- **Unbounded metric labels.** Metric attributes are a few fixed words; no ids, email addresses or titles.

What the logs already hold goes with them: the API logs each request's method, scrubbed address, status and client address. Treat the backend you send to as holding personal data, and keep it as you keep your server logs.

## Settings

| Setting | |
| --- | --- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | The collector's OTLP/HTTP address, such as `http://localhost:4318`. Leave it empty to turn telemetry off. |
| `OTEL_EXPORTER_OTLP_HEADERS` | A hosted service's key, in the form it gives (`authorization=Bearer <key>`, comma-separated pairs). Keep it with your other secrets. |
| `OTEL_SERVICE_NAME` | Overrides `purratrix-api` and `purratrix-worker`. |

The other standard `OTEL_*` settings work as the OpenTelemetry SDK documents them. Examples:
- `OTEL_EXPORTER_OTLP_PROTOCOL=grpc`;
- `OTEL_TRACES_SAMPLER=parentbased_traceidratio` with `OTEL_TRACES_SAMPLER_ARG=0.1`, to keep one trace in ten;
- `OTEL_METRIC_EXPORT_INTERVAL` (milliseconds; default 60000);
- `OTEL_LOGS_EXPORTER=none`, to send no logs.

## Trying it on one server: Grafana in Docker Compose

`deploy/compose/observability.yml` adds [grafana/otel-lgtm](https://github.com/grafana/docker-otel-lgtm), one container holding a collector, Prometheus, Tempo, Loki and Grafana. It points the API at it and loads a Purratrix dashboard.

```
# in .env
GRAFANA_ADMIN_PASSWORD=<a long random password>

docker compose -f docker-compose.prod.yml -f deploy/compose/observability.yml up -d
```

Grafana is published on the server's loopback only, port 3301. Reach it over SSH:
1. `ssh -L 3301:localhost:3301 <server>`;
2. open http://localhost:3301;
3. sign in as `admin` with `GRAFANA_ADMIN_PASSWORD`.

Anonymous access is off and no plugins are downloaded at start-up.

The **Purratrix** dashboard shows:
- requests and their slowest routes, server errors and database time;
- the job queues and finished jobs;
- reminder emails and sign-ins;
- assistant runs and model tokens;
- the event loop and memory;
- recent warnings and errors.

To see the requests behind a spike, open **Explore**, choose Tempo, and search by route or status. From a trace, **Logs for this span** shows its log lines.

Grafana Labs describe the image as meant for development, demos and testing. It runs everything in one container, and its history lasts only as long as its volume and disk do. For a site people rely on, send telemetry to a collector or service that you run or that runs for you: set `OTEL_EXPORTER_OTLP_ENDPOINT` (and `OTEL_EXPORTER_OTLP_HEADERS`) in `.env`, and leave the overlay out. The dashboard in `deploy/observability/purratrix.json` imports into any Grafana whose Prometheus data source has the uid `prometheus` and whose Loki data source has the uid `loki`; change those uids to match yours.

## In development

```
docker compose --profile observability up -d lgtm
```

Then set `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` in `.env` and restart `pnpm dev`. Grafana is at http://localhost:3301, without a sign-in, because it is bound to this machine only. `pnpm dev` doesn't start it.

To stop sending, remove the setting.

## Kubernetes and the cloud

Set the endpoint in the chart's `env`. Put the key, if your service needs one, in the Secret named by `existingSecret`: the chart refuses `OTEL_EXPORTER_OTLP_HEADERS` in `env`.

```yaml
env:
  OTEL_EXPORTER_OTLP_ENDPOINT: http://otel-collector.observability:4318
```

On a cluster, the usual endpoint is a collector there, such as:
- the OpenTelemetry Collector's Helm chart;
- AWS's ADOT collector, sending on to X-Ray and CloudWatch;
- Google's collector for Cloud Trace and Cloud Monitoring;
- Grafana Alloy.

The collector then forwards to your backend. If the chart's NetworkPolicy is on, it limits only what comes in, so the pods can reach a collector anywhere.

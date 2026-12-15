/**
 * The API's settings, read from the environment and checked once at start-up. `.env.example` lists every one.
 *
 * @module
 */

import './load-env.ts'
import { z } from 'zod'
import { isTimeZone } from '@purratrix/graph-core'

const isProduction = process.env.NODE_ENV === 'production'

/** A secret that must be long and must not be a placeholder in production. */
const secret = (name: string, devDefault: string) =>
  z
    .string()
    .default(isProduction ? '' : devDefault)
    .refine((v) => v.length >= 32, `${name} must be at least 32 characters (try: openssl rand -base64 48)`)
    .refine((v) => !isProduction || !/change-me|dev-only/i.test(v), `${name} still has a placeholder value`)

const list = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  )

/** Every setting the API reads from the environment, with its default. `.env.example` lists them all. */
const EnvSchema = z.object({
  /** `production` turns on the strict checks: secure cookies, no development keys, no plain-HTTP provider, no introspection. */
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** The Postgres connection string. */
  DATABASE_URL: z.string(),
  /** The Valkey (or Redis) connection string, for sessions, rate limits, the job queue and run events. */
  REDIS_URL: z.string().default('redis://localhost:6379'),
  /** The port the API listens on. */
  PORT: z.coerce.number().int().default(4000),
  /** The address the API listens on. */
  HOST: z.string().default('0.0.0.0'),
  /** How much the API logs. */
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  /** The URL people open in the browser, with no trailing slash. Redirects, cookies and CSRF checks are built from it. */
  PUBLIC_URL: z.url().default('http://localhost:3000').transform((v) => v.replace(/\/+$/, '')),
  /**
   * The time zone of anyone who hasn't chosen their own, as an IANA name such as `Europe/London`. It decides which day is "today" for them: the day
   * a step was done, and when a deadline is near.
   */
  SITE_TIME_ZONE: z.string().default('UTC').refine(isTimeZone, 'SITE_TIME_ZONE must be an IANA time zone, such as Europe/London'),
  /** How many reverse proxies sit in front of the API (Caddy, a load balancer). Their X-Forwarded-For entries are trusted, no others. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(1),

  /**
   * Keys that turn database ids into public ids (see ids.ts): `<version>:<64 hex>` entries, newest first. Changing the only key changes every
   * public id, so links break; add a new key in front instead and keep the old one.
   */
  ID_ENCRYPTION_KEYS: z
    .string()
    .default(isProduction ? '' : '1:0000000000000000000000000000000000000000000000000000000000000000')
    .refine((v) => v.length > 0, 'ID_ENCRYPTION_KEYS is required (try: echo "1:$(openssl rand -hex 32)")')
    .refine((v) => !isProduction || !/:0{64}/.test(v), 'ID_ENCRYPTION_KEYS still has the development key'),

  /** Keys HMACs the API computes itself (rate-limit buckets and the like). Sessions are opaque ids, not signed values. */
  SESSION_SECRET: secret('SESSION_SECRET', 'dev-only-session-secret-0123456789abcdef'),
  /** Seconds a session may sit unused before it ends. A week by default. */
  SESSION_IDLE_TTL: z.coerce.number().int().positive().default(60 * 60 * 24 * 7),
  /** Seconds a session may live in total, however much it is used. Thirty days by default. */
  SESSION_ABSOLUTE_TTL: z.coerce.number().int().positive().default(60 * 60 * 24 * 30),
  /** Send the session cookie only over HTTPS. On in production; turn it off only for local development over plain HTTP. */
  COOKIE_SECURE: z.stringbool().default(isProduction),

  /** The OpenID Connect provider. Defaults point at the Keycloak realm from docker-compose.yml. */
  OIDC_ISSUER: z.url().default('http://localhost:8080/realms/purratrix'),
  /** Where the API itself reaches the provider when that differs from the public issuer (inside Docker, say). Issuer checks still use OIDC_ISSUER. */
  OIDC_INTERNAL_ISSUER: z.url().optional(),
  /** The client id Purratrix is registered under at the provider. */
  OIDC_CLIENT_ID: z.string().default('purratrix'),
  /** The client's secret at the provider. Required in production. */
  OIDC_CLIENT_SECRET: secret('OIDC_CLIENT_SECRET', 'dev-only-oidc-client-secret-0123456789abcdef'),
  /** The scopes asked for at sign-in, space-separated. */
  OIDC_SCOPES: z.string().default('openid email profile'),
  /**
   * A claim in the ID token holding role names. Roles found there are granted on top of the ones given in Purratrix. Defaults to `roles`, the
   * claim the bundled Keycloak realm sends, so a missing line in .env doesn't quietly ignore them. Set it to `none` to manage roles only in
   * Purratrix (an empty value means unset here, so it can't be the off switch).
   */
  OIDC_ROLES_CLAIM: z
    .string()
    .default('roles')
    .transform((v) => (v === 'none' ? undefined : v)),
  /**
   * Treat the provider's email addresses as verified even without `email_verified: true`. Only for providers that never send the claim but do
   * own the addresses (a company directory). Keycloak sends it, so leave this off with the bundled setup.
   */
  OIDC_TRUST_EMAIL: z.stringbool().default(false),
  /** Allow plain-HTTP providers. Only for local development. */
  OIDC_ALLOW_INSECURE: z.stringbool().default(!isProduction),

  /** Verified email addresses that are made admins when they sign in, so a fresh install has someone who can grant roles. */
  BOOTSTRAP_ADMIN_EMAILS: list,

  /** Turn on GraphQL introspection. On in development, off in production unless asked for. */
  GRAPHQL_INTROSPECTION: z.stringbool().default(!isProduction),

  /**
   * The authoring assistant's model: any service with an OpenAI-style chat completions API (Gemini, OpenRouter, Ollama, LM Studio, vLLM), by the URL
   * that ends before `/chat/completions`. Without a URL and a model the assistant is off and hidden. See docs/ai.md.
   */
  AI_BASE_URL: z.url().optional().transform((v) => v?.replace(/\/+$/, '')),
  /** Sent as a bearer token. Local servers such as Ollama need none. */
  AI_API_KEY: z.string().optional(),
  /** The model's name, as the service knows it (`gemini-2.5-flash`, `llama3.1`). Set it with AI_BASE_URL or not at all. */
  AI_MODEL: z.string().optional(),
  /** Ask for JSON with `response_format: json_object`. Turn it off for a server that refuses the field; answers are still checked. */
  AI_JSON_MODE: z.stringbool().default(true),
  /** The most tokens a run may send in one request, sources included. Larger sources are refused before anything is sent, to keep the bill known. */
  AI_MAX_CONTEXT_TOKENS: z.coerce.number().int().min(2000).default(100_000),
  /** The most tokens one answer may have. */
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(256).default(8000),
  /** Runs a day for the whole site. 0 lets nobody start one. */
  AI_MAX_RUNS_PER_DAY: z.coerce.number().int().min(0).default(50),
  /** Seconds to wait for one answer. Local models on a small machine can be slow. */
  AI_TIMEOUT_SECONDS: z.coerce.number().int().min(10).default(300),
  /** The most tokens one revision may use in all. A revision sends the whole conversation again after each round of edits, so this grows quickly. */
  AI_MAX_RUN_TOKENS: z.coerce.number().int().min(2000).default(400_000),
  /**
   * Whether a draft is checked against its sources once more before it is offered: the model goes through who each step is for, task types, deadlines
   * and citations, and corrects its outline. It roughly doubles what a draft costs, since the sources are sent again.
   */
  AI_DRAFT_REVIEW: z.stringbool().default(true),
  /** The most times one revision may call the model. */
  AI_MAX_TOOL_STEPS: z.coerce.number().int().min(1).max(100).default(25),
  /** Work through queued runs inside the API process. Turn it off when `node src/worker.ts` runs them in a process of its own. */
  AI_WORKER: z.stringbool().default(true),
  /** Runs worked on at once. A free tier or a local model answers one request at a time. */
  AI_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(1),
  /**
   * When the daily check of roadmaps' web pages runs, as a cron pattern in UTC (see recheck.ts), or `off`. Only roadmaps that ask for re-checks are
   * checked, and only a changed page calls the model.
   */
  AI_RECHECK_CRON: z.string().trim().min(1).default('0 6 * * *'),

  /**
   * Lets editors connect their own AI agent (Claude Code, Claude Desktop, VS Code and others) at `<PUBLIC_URL>/mcp`. The agent signs in through the
   * identity provider with OAuth, so the provider must be set up for it first: see docs/mcp.md. Off by default.
   */
  MCP_ENABLED: z.stringbool().default(false),

  /**
   * The mail server reminder emails go out through: the same one Keycloak uses for sign-in emails. Reminders are offered only when SMTP_HOST and
   * SMTP_FROM are set. See docs/reminders.md.
   */
  SMTP_HOST: z.string().optional(),
  /** The mail server's port: 587 for STARTTLS, 465 for TLS from the start, 1025 for Mailpit in development. */
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  /** The From address, such as `Purratrix <noreply@example.org>`. */
  SMTP_FROM: z.string().optional(),
  /** Whether to sign in to the mail server with SMTP_USER and SMTP_PASSWORD. */
  SMTP_AUTH: z.stringbool().default(true),
  /** The mail server account. */
  SMTP_USER: z.string().optional(),
  /** The mail server password. */
  SMTP_PASSWORD: z.string().optional(),
  /** Upgrade the connection with STARTTLS, and refuse to send if the server doesn't offer it. */
  SMTP_STARTTLS: z.stringbool().default(true),
  /** Use TLS from the start (usually port 465) instead of STARTTLS. */
  SMTP_SSL: z.stringbool().default(false),
  /** The hour of a person's own day (0 to 23) from which their reminder email goes out. */
  REMINDER_HOUR: z.coerce.number().int().min(0).max(23).default(8),
  /**
   * Where to send traces, metrics and logs over OTLP (HTTP), such as http://otel-collector:4318. Unset, nothing is collected or sent. The SDK reads
   * the other standard OTEL_* settings itself (headers, protocol, sampling); see docs/observability.md.
   */
  OTEL_EXPORTER_OTLP_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
  /** The service name telemetry is reported under. Defaults to purratrix-api, or purratrix-worker for the separate worker. */
  OTEL_SERVICE_NAME: z.string().max(100).optional(),
}).refine((e) => !e.AI_BASE_URL === !e.AI_MODEL, { message: 'Set AI_BASE_URL and AI_MODEL together, or neither', path: ['AI_MODEL'] })

// An empty line in .env (`SMTP_USER=`) means unset, as it does to Docker Compose's `${VAR:-default}`, so both pick the same default.
const parsed = EnvSchema.safeParse(Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== '')))
if (!parsed.success) {
  console.error('Invalid configuration:\n' + parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n'))
  process.exit(1)
}

/** The API's settings, read from the environment once at start-up and checked. The process exits with a list of problems if any is wrong. */
export const env = parsed.data
/** The type of `env`. */
export type Env = typeof env

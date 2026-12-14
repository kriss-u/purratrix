import './load-env.ts'
import { z } from 'zod'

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

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string(),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  PORT: z.coerce.number().int().default(4000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  /** The URL people open in the browser, with no trailing slash. Redirects, cookies and CSRF checks are built from it. */
  PUBLIC_URL: z.url().default('http://localhost:3000').transform((v) => v.replace(/\/+$/, '')),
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
  /** Seconds a session may sit unused before it ends, and the most it can live in total. */
  SESSION_IDLE_TTL: z.coerce.number().int().positive().default(60 * 60 * 24 * 7),
  SESSION_ABSOLUTE_TTL: z.coerce.number().int().positive().default(60 * 60 * 24 * 30),
  COOKIE_SECURE: z.stringbool().default(isProduction),

  /** The OpenID Connect provider. Defaults point at the Keycloak realm from docker-compose.yml. */
  OIDC_ISSUER: z.url().default('http://localhost:8080/realms/purratrix'),
  /** Where the API itself reaches the provider when that differs from the public issuer (inside Docker, say). Issuer checks still use OIDC_ISSUER. */
  OIDC_INTERNAL_ISSUER: z.url().optional(),
  OIDC_CLIENT_ID: z.string().default('purratrix'),
  OIDC_CLIENT_SECRET: secret('OIDC_CLIENT_SECRET', 'dev-only-oidc-client-secret-0123456789abcdef'),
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
})

// An empty line in .env (`SMTP_USER=`) means unset, as it does to Docker Compose's `${VAR:-default}`, so both pick the same default.
const parsed = EnvSchema.safeParse(Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== '')))
if (!parsed.success) {
  console.error('Invalid configuration:\n' + parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n'))
  process.exit(1)
}

export const env = parsed.data
export type Env = typeof env

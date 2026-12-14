/**
 * Sets up the bundled Keycloak for agents connecting over MCP: `pnpm --filter @purratrix/api keycloak:mcp` (or `--remove` to take it out again).
 *
 * Agents register themselves with a client ID metadata document: their client id is the URL of a small JSON file describing them, which Keycloak
 * fetches. This adds a client policy that accepts such clients from trusted domains only, and lets them ask for a token for exactly one resource,
 * `<PUBLIC_URL>/mcp`, which Keycloak then names as the token's audience. Purratrix accepts no other token at /mcp.
 *
 * It goes through Keycloak's admin API rather than the realm file because Keycloak refuses to start with this policy in its realm while its two
 * experimental features (`cimd`, `resource-indicators`) are off, and because a realm file is only imported once: this works on a running realm.
 * It is safe to run again; it replaces only its own profile and policy and leaves an admin's others alone.
 *
 * Settings, from the environment (the root .env is read for local runs):
 * - KC_ADMIN_URL: where Keycloak answers, e.g. http://localhost:8080 or http://keycloak:8080/idp. Defaults to OIDC_ISSUER without `/realms/…`.
 * - KC_BOOTSTRAP_ADMIN_USERNAME and KC_BOOTSTRAP_ADMIN_PASSWORD: a Keycloak admin in the master realm.
 * - MCP_TRUSTED_DOMAINS: comma-separated domains agents' metadata documents and redirect addresses may be on. Defaults to Claude's
 *   (claude.ai, and localhost and 127.0.0.1 for agents running on the person's own machine).
 * - PUBLIC_URL and OIDC_ISSUER, as for the API.
 *
 * @module
 */

import './load-env.ts'
import { z } from 'zod'

const PROFILE = 'purratrix-mcp-agents'
const POLICY = 'purratrix-mcp-agents'

const Settings = z.object({
  PUBLIC_URL: z.url().default('http://localhost:3000').transform((v) => v.replace(/\/+$/, '')),
  OIDC_ISSUER: z.url().default('http://localhost:8080/realms/purratrix').transform((v) => v.replace(/\/+$/, '')),
  KC_ADMIN_URL: z.url().optional(),
  KC_BOOTSTRAP_ADMIN_USERNAME: z.string().min(1).default('admin'),
  KC_BOOTSTRAP_ADMIN_PASSWORD: z.string().min(1, 'Set KC_BOOTSTRAP_ADMIN_PASSWORD to a Keycloak admin password'),
  MCP_TRUSTED_DOMAINS: z
    .string()
    .default('claude.ai,localhost,127.0.0.1')
    .transform((v) => v.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean))
    .pipe(z.array(z.string().regex(/^(\*\.)?[a-z0-9.-]+$/, 'A trusted domain is a host name, optionally starting with *.')).min(1)),
})

/** The client profile: what Keycloak does with a client that identifies itself by a metadata document. */
const agentProfile = (resource: string, domains: string[]) => ({
  name: PROFILE,
  description: 'AI agents (MCP clients) that identify themselves with a client ID metadata document. Added by Purratrix (keycloak-mcp.ts).',
  executors: [
    {
      executor: 'client-id-metadata-document',
      configuration: {
        'cimd-allow-http-scheme': 'false',
        'cimd-allow-permitted-domains': domains,
        // The only resource such a client may ask for; Keycloak puts it in the token's audience, and Purratrix checks it.
        'cimd-resource-indicator-allow-list': [resource],
        'only-allow-confidential-client': 'false',
        // Claude Desktop lists a grant meant for confidential clients while being a public one; it signs in with the code flow and PKCE regardless.
        'accept-public-client-with-confidential-client-only-grant': 'true',
      },
    },
  ],
})

/** The client policy: which clients the profile applies to (those whose id is an https URL on a trusted domain). */
const agentPolicy = (domains: string[]) => ({
  name: POLICY,
  description: 'Clients whose id is the https URL of a metadata document on a trusted domain. Added by Purratrix (keycloak-mcp.ts).',
  enabled: true,
  conditions: [{ condition: 'client-id-uri', configuration: { 'client-id-uri-scheme': ['https'], 'client-id-uri-allow-permitted-domains': domains } }],
  profiles: [PROFILE],
})

/** Keeps every entry but the one named `name`, then adds `ours` when it is given. */
const withOurs = <T extends { name: string }>(list: T[] | undefined, name: string, ours: T | null): T[] => [...(list ?? []).filter((x) => x.name !== name), ...(ours ? [ours] : [])]

async function main() {
  const parsed = Settings.safeParse(process.env)
  if (!parsed.success) {
    for (const i of parsed.error.issues) console.error(`${i.path.join('.')}: ${i.message}`)
    process.exit(1)
  }
  const s = parsed.data
  const remove = process.argv.includes('--remove')
  const issuer = new URL(s.OIDC_ISSUER)
  const realm = /\/realms\/([^/]+)$/.exec(issuer.pathname)?.[1]
  if (!realm) throw new Error('OIDC_ISSUER does not end in /realms/<realm>, so this is not a Keycloak realm')
  const base = (s.KC_ADMIN_URL ?? s.OIDC_ISSUER.replace(/\/realms\/[^/]+$/, '')).replace(/\/+$/, '')
  const resource = `${s.PUBLIC_URL}/mcp`

  const tokenRes = await fetch(`${base}/realms/master/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'password', client_id: 'admin-cli', username: s.KC_BOOTSTRAP_ADMIN_USERNAME, password: s.KC_BOOTSTRAP_ADMIN_PASSWORD }),
  })
  if (!tokenRes.ok) throw new Error(`Could not sign in to Keycloak's admin API at ${base} (HTTP ${tokenRes.status})`)
  const { access_token: token } = z.object({ access_token: z.string() }).parse(await tokenRes.json())
  const api = async (path: string, init?: RequestInit) => {
    const res = await fetch(`${base}/admin/realms/${realm}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } })
    if (!res.ok) throw new Error(`Keycloak refused ${init?.method ?? 'GET'} ${path} (HTTP ${res.status}): ${(await res.text()).slice(0, 300)}`)
    return res.status === 204 ? null : res.json()
  }

  if (!remove) {
    const info = (await fetch(`${base}/admin/serverinfo`, { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json())) as { features?: { name: string; enabled: boolean }[] }
    const on = new Set((info.features ?? []).filter((f) => f.enabled).map((f) => f.name))
    const missing = ['CIMD', 'RESOURCE_INDICATORS'].filter((f) => !on.has(f))
    if (missing.length) {
      console.error(`Keycloak must be started with KC_FEATURES=cimd,resource-indicators first (missing: ${missing.join(', ')}). See docs/mcp.md.`)
      process.exit(1)
    }
  }

  // Policies refer to profiles, so a new profile goes in before its policy, and a policy comes out before its profile.
  const profiles = z.object({ profiles: z.array(z.object({ name: z.string() }).passthrough()).optional() }).parse(await api('/client-policies/profiles'))
  const policies = z.object({ policies: z.array(z.object({ name: z.string() }).passthrough()).optional() }).parse(await api('/client-policies/policies'))
  if (remove) {
    await api('/client-policies/policies', { method: 'PUT', body: JSON.stringify({ policies: withOurs(policies.policies, POLICY, null) }) })
    await api('/client-policies/profiles', { method: 'PUT', body: JSON.stringify({ profiles: withOurs(profiles.profiles, PROFILE, null) }) })
    console.log(`Removed the MCP agent policy from realm "${realm}".`)
  } else {
    await api('/client-policies/profiles', { method: 'PUT', body: JSON.stringify({ profiles: withOurs(profiles.profiles, PROFILE, agentProfile(resource, s.MCP_TRUSTED_DOMAINS)) }) })
    await api('/client-policies/policies', { method: 'PUT', body: JSON.stringify({ policies: withOurs(policies.policies, POLICY, agentPolicy(s.MCP_TRUSTED_DOMAINS)) }) })
    console.log(`Realm "${realm}" now accepts MCP agents from ${s.MCP_TRUSTED_DOMAINS.join(', ')}, with tokens for ${resource}.`)
    console.log('Set MCP_ENABLED=true for the API, and restart it.')
  }
}

if (import.meta.main) await main()

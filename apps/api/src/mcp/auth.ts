/**
 * How agents prove who they are. The MCP endpoint is an OAuth 2.1 resource server: an agent gets an access token from the identity provider
 * (Keycloak, set up as in docs/mcp.md) for the resource `<PUBLIC_URL>/mcp`, and sends it as a bearer token. Purratrix never sees a password and
 * keeps no agent credentials of its own.
 *
 * A token is accepted only if the provider signed it, it is unexpired, and its audience names this server (RFC 8707), so a token the provider issued
 * for something else can't be replayed here. The person it names must already have an account, made by signing in once in a browser, and the
 * account is read on every request, so a disabled account or a lost role takes effect at once.
 *
 * @module
 */

import { jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose'
import { env } from '../env.ts'
import { issuer, providerKeys } from '../auth/oidc.ts'

/** This server's canonical URI as a protected resource: what tokens must name as their audience and what agents ask the provider for. */
export const mcpResource = (): string => `${env.PUBLIC_URL}/mcp`

/** Where the protected resource metadata is (RFC 9728), at the path-suffixed well-known address clients look at first. */
export const metadataUrl = (): string => `${new URL(env.PUBLIC_URL).origin}/.well-known/oauth-protected-resource${new URL(mcpResource()).pathname}`

/** The protected resource metadata (RFC 9728): which authorization server issues tokens for this server, and how to send them. */
export type ResourceMetadata = {
  /** The resource's canonical URI. */
  resource: string
  /** The issuers whose tokens it accepts. */
  authorization_servers: string[]
  /** How a token is sent: only in the Authorization header. */
  bearer_methods_supported: string[]
  /** A name for consent screens and logs. */
  resource_name: string
}

/** The metadata this server publishes. */
export const resourceMetadata = (): ResourceMetadata => ({
  resource: mcpResource(),
  authorization_servers: [issuer()],
  bearer_methods_supported: ['header'],
  resource_name: 'Purratrix',
})

/** The `WWW-Authenticate` value for a 401: where the metadata is, and why the token (if any) was refused. */
export const challenge = (error?: 'invalid_token'): string => `Bearer resource_metadata="${metadataUrl()}"${error ? `, error="${error}"` : ''}`

/** Only asymmetric algorithms: a token signed with a shared secret could have been made by anyone who holds it. */
const ALGORITHMS = ['RS256', 'RS384', 'RS512', 'PS256', 'PS384', 'PS512', 'ES256', 'ES384', 'ES512', 'EdDSA']

/** What a valid access token says about who sent it. */
export type AgentIdentity = {
  /** `<issuer>|<subject>`, the key accounts are stored under (see oidc.ts `finishSignIn`). */
  subject: string
  /** The client the agent registered as (its client ID metadata document URL, for most agents), for logs. */
  client: string | null
}

/** Where `verifyAccessToken` gets the provider's keys. Tests give their own. */
let keys: () => Promise<JWTVerifyGetKey> = providerKeys

/** Replaces where signing keys come from (null goes back to the provider's JWKS). For tests. */
export const useKeys = (f: (() => Promise<JWTVerifyGetKey>) | null): void => {
  keys = f ?? providerKeys
}

/**
 * Checks an access token: signed by the provider with an asymmetric key, issued by OIDC_ISSUER, for this server's resource, unexpired, and an access
 * token rather than an ID or refresh token. Throws on anything else; the message is for logs, never for the client.
 */
export async function verifyAccessToken(token: string, now?: Date): Promise<AgentIdentity> {
  const { payload } = await jwtVerify(token, await keys(), {
    issuer: issuer(),
    audience: mcpResource(),
    algorithms: ALGORITHMS,
    requiredClaims: ['sub', 'exp', 'iat'],
    clockTolerance: 30,
    ...(now && { currentDate: now }),
  })
  // Keycloak marks its token kinds; an ID token for a client of the same name must not pass as an access token.
  const typ = (payload as JWTPayload & { typ?: unknown }).typ
  if (typ !== undefined && typ !== 'Bearer') throw new Error('Not an access token')
  return { subject: `${payload.iss}|${payload.sub}`, client: typeof payload.azp === 'string' ? payload.azp : null }
}

/** The bearer token in an Authorization header, or null. Tokens only ever come in the header, never in the URL (MCP authorization). */
export function bearerToken(header: string | undefined): string | null {
  const m = /^Bearer ([A-Za-z0-9\-._~+/]+=*)$/i.exec(header?.trim() ?? '')
  return m && m[1]!.length <= 8192 ? m[1]! : null
}

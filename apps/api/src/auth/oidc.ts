/**
 * The OpenID Connect relying party. Purratrix is a confidential client using the authorization code flow with PKCE (S256), state and nonce;
 * tokens never reach the browser. Any standard provider works; the bundled one is Keycloak, which brokers SAML, LDAP and social logins in turn.
 *
 * When the API reaches the provider at a different address than browsers do (inside Docker), OIDC_INTERNAL_ISSUER is used for the HTTP calls
 * only. The issuer the tokens are checked against is always OIDC_ISSUER.
 *
 * @module
 */

import * as client from 'openid-client'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { env } from '../env.ts'

const publicIssuer = env.OIDC_ISSUER.replace(/\/+$/, '')
const internalIssuer = env.OIDC_INTERNAL_ISSUER?.replace(/\/+$/, '')

/** Sends a provider URL to the internal address when one is configured. */
export const toInternal = (url: string) => (internalIssuer && url.startsWith(publicIssuer) ? internalIssuer + url.slice(publicIssuer.length) : url)

const internalFetch: client.CustomFetch = (url, options) => fetch(toInternal(url), options as RequestInit)

let configuration: Promise<client.Configuration> | null = null

/** The provider's configuration, discovered once and cached. A failed discovery is retried on the next call instead of being cached. */
export function oidcConfig(): Promise<client.Configuration> {
  configuration ??= client
    .discovery(new URL(publicIssuer), env.OIDC_CLIENT_ID, undefined, client.ClientSecretBasic(env.OIDC_CLIENT_SECRET), {
      [client.customFetch]: internalFetch,
      execute: env.OIDC_ALLOW_INSECURE ? [client.allowInsecureRequests] : [],
    })
    .catch((error: unknown) => {
      configuration = null
      throw error
    })
  return configuration
}

/** Where the provider sends the browser back after sign-in. It must be registered with the provider exactly. */
export const callbackUrl = (): string => `${env.PUBLIC_URL}/auth/callback`

/** One sign-in attempt: what the callback must see again to accept the answer. */
export type Flow = {
  /** A random value the provider sends back, tying the answer to this attempt (CSRF protection). */
  state: string
  /** A random value the ID token must carry, so an old token can't be replayed. */
  nonce: string
  /** The PKCE code verifier, proving the code exchange comes from whoever started the sign-in. */
  verifier: string
  /** Where to go after signing in: a path on this site, already checked with `safeNext`. */
  next: string
}

/** How to start a sign-in. */
export type SignInOptions = {
  /** Open the provider's registration page instead of its login page, where the provider supports it. */
  signUp?: boolean
  /** Skip the provider's own page and go straight to one brokered provider (Keycloak's `kc_idp_hint`). */
  idpHint?: string
}

/** The provider's address for this sign-in, and what the callback will check. */
export type SignInStart = {
  /** Where to send the browser. */
  url: URL
  /** What to keep for the callback. */
  flow: Flow
}

/** Builds the URL that sends the browser to the provider, and the values the callback will check. */
export async function beginSignIn(next: string, options: SignInOptions = {}): Promise<SignInStart> {
  const config = await oidcConfig()
  const flow: Flow = { state: client.randomState(), nonce: client.randomNonce(), verifier: client.randomPKCECodeVerifier(), next }
  const params: Record<string, string> = {
    redirect_uri: callbackUrl(),
    scope: env.OIDC_SCOPES,
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: await client.calculatePKCECodeChallenge(flow.verifier),
    code_challenge_method: 'S256',
  }
  // `prompt=create` opens the registration page on providers that support it (OIDC Prompt Create 1.0; Keycloak does).
  if (options.signUp) params.prompt = 'create'
  // Keycloak's way to skip its own login page and go straight to one brokered provider, such as a university's SAML IdP.
  if (options.idpHint) params.kc_idp_hint = options.idpHint
  return { url: client.buildAuthorizationUrl(config, params), flow }
}

/** Who signed in, as the provider's ID token says. */
export type SignInResult = {
  /** `<issuer>|<subject>`: the stable key for the person, since a subject is unique only within its issuer. */
  subject: string
  /** Their email address, lower case, if the provider sent one. */
  email: string | null
  /** Whether the provider says it owns the address (`email_verified`). */
  emailVerified: boolean
  /** Their name, or their user name when the provider has no name. */
  name: string
  /** Role names from the claim OIDC_ROLES_CLAIM names, if any. */
  roles: string[]
  /** The provider's session id, which a back-channel logout names to end this session. */
  sid?: string
  /** The raw ID token, kept with the session for the logout hint. */
  idToken?: string
  /** Everything the ID token said, for attributes that read their value from a claim (see attributes.ts). Never logged or stored as is. */
  claims: Record<string, unknown>
}

/** Finishes a sign-in: checks the provider's answer against the flow and exchanges the code. Throws on anything unexpected. */
export async function finishSignIn(currentUrl: URL, flow: Flow): Promise<SignInResult> {
  const config = await oidcConfig()
  const tokens = await client.authorizationCodeGrant(config, currentUrl, {
    expectedState: flow.state,
    expectedNonce: flow.nonce,
    pkceCodeVerifier: flow.verifier,
    idTokenExpected: true,
  })
  const claims = tokens.claims()
  if (!claims) throw new Error('The provider returned no ID token')
  const rolesClaim = env.OIDC_ROLES_CLAIM ? readPath(claims, env.OIDC_ROLES_CLAIM) : undefined
  return {
    // The subject is only unique within its issuer, so the pair is what identifies a person.
    subject: `${claims.iss}|${claims.sub}`,
    email: typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : null,
    emailVerified: claims.email_verified === true,
    name: typeof claims.name === 'string' ? claims.name : typeof claims.preferred_username === 'string' ? claims.preferred_username : '',
    roles: Array.isArray(rolesClaim) ? rolesClaim.filter((r): r is string => typeof r === 'string') : [],
    sid: typeof claims.sid === 'string' ? claims.sid : undefined,
    idToken: tokens.id_token,
    claims: { ...claims },
  }
}

/** Reads a dotted path such as `realm_access.roles` out of a claims object. */
function readPath(source: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((value, part) => (value && typeof value === 'object' ? (value as Record<string, unknown>)[part] : undefined), source)
}

/** Where to send the browser so the provider ends its session too. Null when the provider has no end-session endpoint. */
export async function endSessionUrl(idToken: string | undefined): Promise<string | null> {
  const config = await oidcConfig()
  if (!config.serverMetadata().end_session_endpoint) return null
  const params: Record<string, string> = { post_logout_redirect_uri: `${env.PUBLIC_URL}/`, client_id: env.OIDC_CLIENT_ID }
  if (idToken) params.id_token_hint = idToken
  return client.buildEndSessionUrl(config, params).href
}

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null

/** The provider's signing keys, fetched from its JWKS and cached (jose refetches them when a token names a key it hasn't seen). */
export async function providerKeys(): Promise<ReturnType<typeof createRemoteJWKSet>> {
  const config = await oidcConfig()
  const jwksUri = config.serverMetadata().jwks_uri
  if (!jwksUri) throw new Error('The provider publishes no JWKS')
  jwks ??= createRemoteJWKSet(new URL(toInternal(jwksUri)))
  return jwks
}

/** The issuer tokens must name: OIDC_ISSUER without a trailing slash. */
export const issuer = (): string => publicIssuer

const BACKCHANNEL_EVENT = 'http://schemas.openid.net/event/backchannel-logout'

/** What a verified back-channel logout token says. */
export type LogoutToken = {
  /** The provider session to end, if it names one. */
  sid?: string
  /** The person, if it names them. */
  sub?: string
  /** The token's id, remembered for a while so the same token can't be used twice. */
  jti: string
}

/**
 * Checks a back-channel logout token (OIDC Back-Channel Logout 1.0, section 2.6): signed by the provider, meant for this client, recent,
 * carrying the logout event and no nonce. Returns its `sid` and `sub` and `jti` for the caller to act on.
 */
export async function verifyLogoutToken(token: string): Promise<LogoutToken> {
  const { payload } = await jwtVerify(token, await providerKeys(), { issuer: publicIssuer, audience: env.OIDC_CLIENT_ID, maxTokenAge: '5m', typ: undefined })
  const events = payload.events as Record<string, unknown> | undefined
  if (!events || typeof events !== 'object' || !(BACKCHANNEL_EVENT in events)) throw new Error('Not a logout token')
  if ('nonce' in payload) throw new Error('A logout token must not carry a nonce')
  if (!payload.jti) throw new Error('A logout token needs a jti')
  const sid = typeof payload.sid === 'string' ? payload.sid : undefined
  if (!sid && !payload.sub) throw new Error('A logout token needs a sid or a sub')
  return { sid, sub: payload.sub, jti: payload.jti }
}

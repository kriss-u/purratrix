---
title: Security model
---

# Security model

This page says what Purratrix protects, how, and where the limits are. Report vulnerabilities privately (see [SECURITY.md](../SECURITY.md)), not in public issues.

## Identity and sessions

- **Single sign-on only.** Purratrix stores no passwords. People sign in at an OpenID Connect provider: the bundled Keycloak, or your own (Entra ID, Okta, Google Workspace, Zitadel and the like). Keycloak can broker SAML (Shibboleth, InCommon, ADFS), LDAP and Active Directory, and social logins, so an institution signs in with its existing accounts.
- **Authorization code flow with PKCE (S256), state and nonce**, run by the API as a confidential client (backend-for-frontend). Tokens never reach the browser. A short-lived flow cookie ties the callback to the browser that started it, which stops login CSRF. Each flow can be used once.
- **Opaque server-side sessions.** The cookie holds 32 random bytes; Valkey stores the session under the SHA-256 of that value. Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` with the `__Host-` prefix over HTTPS. Sessions end after an idle timeout, an absolute lifetime, sign-out, an admin disabling the account, or a back-channel logout from the provider.
- **Account linking is by the provider's subject.** Email is only used to link an account that predates single sign-on, and only when the provider marks the address verified.
- **Keycloak defaults** in `deploy/keycloak/purratrix-realm.json`: email verification, brute-force lockout, 12+ character passwords hashed with Argon2, TOTP and passkeys (WebAuthn) available, ES256-signed tokens, no implicit or password grants.

## Authorization

- Role-based. Everyone signed in is a member (personalise and track roadmaps). `editor` adds `content:write`; `admin` adds `users:manage`. The mapping lives in `apps/api/src/auth/rbac.ts`.
- The API checks a permission on every protected GraphQL field (Pothos scope auth). The web app checks too, but only to avoid rendering pages that would fail; it is never the enforcement point.
- Roles come from two places and add up: roles granted in Purratrix's Users page, and roles the provider asserts in a claim (`OIDC_ROLES_CLAIM`). With Keycloak, put people in the `purratrix-editors` or `purratrix-admins` group, or map a directory group to them.
- Role changes and disabling take effect on the next request, not at the next sign-in.
- Each roadmap is open to everyone, to anyone signed in, or to chosen cohorts (`apps/api/src/access.ts`). The API applies it to the home page, lists, the roadmap itself and progress; a roadmap someone cannot open answers exactly like one that does not exist. Only attributes an admin or the sign-in sets can grant access, never answers people give about themselves, and a missing value means no access. Editors and admins can open every roadmap.

## Identifiers

- Rows are keyed by UUIDv7 (Postgres 18's `uuidv7()`), so new keys append to the end of each index. Older rows keep their v4 keys.
- A v7 key contains its creation time, so no key leaves the API as it is. Every id a client sees is the key encrypted with AES-256, which for a 16-byte UUID is a single block cipher call: a keyed, reversible permutation. Each row always maps to the same 23-character public id, which reveals neither creation time nor order, and can't be guessed or counted.
- The GraphQL `PublicID` scalar encrypts on output and decrypts on input. Links to buckets inside roadmap documents are translated the same way. A test fails the build if any field or argument uses the plain `ID` scalar.
- No database id is stored inside JSON. Bucket links live in link tables with foreign keys (`roadmap_version_link`, `bucket_version_link`), so a bucket in use cannot be deleted, and the API puts them back into a document only when it hands one to an editor (translated as above). Published graphs carry no links at all: the compiler copies connectors field by field, so readers never get a bucket id, raw or encrypted.
- As a backstop, the `JSON` scalar checks every response for a value that is exactly a UUID. Outside production that fails the request, so a test or developer sees it at once. In production the value is replaced with null and the field path is logged at error level, so the page still loads. A forged public id usually fails to decode, and when it does decode it gives a random UUID that matches no row.
- Keys come from `ID_ENCRYPTION_KEYS` and carry a version character, so a new key can be added in front while ids made with the old one still decode. Public ids are obfuscation, not authorization: every request is still checked against permissions.

## Request hardening

- CSRF: `SameSite=Lax` cookies, GraphQL Yoga's CSRF prevention (JSON content type or a custom header required), and an `Origin` check on every state-changing request. Sign-out is a mutation, so another site cannot sign anyone out.
- GraphQL limits (graphql-armor): depth, aliases, directives, tokens and cost. Introspection and field suggestions are off in production.
- Rate limits backed by Valkey: 600 requests a minute per client in general, 20 a minute on the sign-in endpoints.
- Security headers: a Content Security Policy (no third-party origins, no framing, no plugins), HSTS, `nosniff`, a strict referrer policy and a restrictive permissions policy. Unexpected server errors are masked in production; logs redact cookies and authorization headers.
- Input: every GraphQL argument and every environment variable is validated with Zod. Production refuses to start with a missing, short or placeholder secret.

## Deadline reminders

See [reminders.md](reminders.md#security-and-privacy): hashed one-time unsubscribe tokens, escaped editor text, and mail only to the address the identity provider gave.

## Observability

Off unless configured. See [observability.md](observability.md#what-is-never-sent): addresses with tokens are scrubbed, Valkey commands carry no keys, SQL carries no values, and no body, header or GraphQL variable is recorded. Grafana in the optional overlay asks for a password and listens on loopback only.

## The authoring assistant

See [ai.md](ai.md). Editors' own agents, connected over MCP, are covered in [mcp.md](mcp.md#security).
- **Sources.** Uploads need `content:write`, a custom header that a form on another site can't send, and the same-origin check, and are limited to 20 MB.
  Fetching a web page refuses loopback, private, link-local and metadata addresses. It checks them inside the connection's own DNS lookup (so DNS
  rebinding can't get around it) and again after every redirect.
- **What the model sees and says.** Sources are fenced as data in the prompt, and the model's answer is parsed against a strict schema. Neither is
  rendered as markup.
- **What a run can change.** A run writes only a proposal. A person applies it to the draft, with a revision check, and the assistant has no way to
  publish.
- **Progress.** While a run works, its events (the model's text, each edit) and its working copy are kept in Valkey, capped at 1000 events and expiring a
  day after the run. They're read with the same permissions as the run, and the model's text is shown only as text.
- **Secrets and errors.** The API key stays in the server's environment. Errors reach clients as codes with fixed messages, never the provider's text.

## Deployment hardening

- Only Caddy publishes ports. Containers drop every Linux capability they don't need, can't gain privileges, and run with read-only root filesystems where the software allows it.
- Keycloak's admin console is never served on the public address. It is published only on the server's loopback for access over SSH, unless you list trusted networks in `ADMIN_ALLOW_CIDRS`.
- Keycloak has its own database and role, separate from Purratrix's.
- Nightly `pg_dump` of both databases, kept for 14 days by default. Back up the `backups/` folder off the machine.

## Post-quantum cryptography

The aim is that traffic recorded today cannot be decrypted later by a quantum computer ("harvest now, decrypt later"), and that nothing Purratrix itself signs or encrypts depends on algorithms a quantum computer breaks.

| Where | What is used | Quantum-safe? |
|---|---|---|
| Browser to Caddy (TLS 1.3) | Hybrid **X25519MLKEM768** key exchange (ML-KEM, FIPS 203), offered first; X25519 and P-256 kept for older clients | Yes, for every client that supports it (current Chrome, Edge, Firefox, Safari). Older clients fall back to classical key exchange. |
| Session cookies | 256-bit random identifiers, SHA-256 at rest | Yes: only symmetric primitives, where Grover's algorithm leaves at least 128-bit security |
| Passwords | Argon2 in Keycloak | Yes (symmetric) |
| Sign-in state, CSRF, rate limits | Random values and HMAC/SHA-256 | Yes |
| Public ids | AES-256 over each 128-bit UUID | Yes (about 128-bit security under Grover) |
| ID tokens from the provider (ES256 by default) | ECDSA signatures, checked once at sign-in and then discarded | **No.** A provider signature is the provider's choice. No mainstream identity provider issues ML-DSA tokens yet. Because tokens never serve as sessions here, a future forgery would also need a live sign-in exchange over TLS, which the hybrid key exchange protects. Switch to ML-DSA when Keycloak supports it. |
| SAML or OIDC federation with your institution's IdP | That IdP's RSA or ECDSA keys | **No**, and outside Purratrix's control. |
| Container to container (inside the Docker network) | Plain HTTP on a private network | Not encrypted. If your threat model includes the host network, put the stack on an encrypted overlay (WireGuard) or a service mesh. |

Check the edge yourself with OpenSSL 3.5 or later:

```
openssl s_client -connect your.host:443 -groups X25519MLKEM768 </dev/null 2>&1 | grep 'Negotiated TLS1.3 group'
# Negotiated TLS1.3 group: X25519MLKEM768
```

## Known gaps

- Inline scripts are allowed by the Content Security Policy, because Next.js needs them. Per-request nonces are planned.
- No audit log yet, beyond structured API logs of sign-ins and access changes.
- Container images are not yet signed, and there is no SBOM.

import path from 'node:path'
import type { NextConfig } from 'next'

const apiUrl = process.env.API_URL ?? 'http://localhost:4000/graphql'
const apiOrigin = new URL(apiUrl).origin
const isDev = process.env.NODE_ENV !== 'production'

/**
 * A strict policy for everything but inline scripts and styles: Next.js injects inline bootstrap scripts and Chakra (Emotion) injects inline
 * styles. Moving scripts to per-request nonces would make every page dynamic; until then, inline script is allowed but nothing can be loaded
 * from another origin, framed, or posted elsewhere. Development also needs eval for React Refresh.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? ' ws:' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
]

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(process.cwd(), '../..'),
  transpilePackages: ['@purratrix/graph-core'],
  poweredByHeader: false,
  // Uploads to the assistant's sources pass through the development rewrite below, which would cut bodies off at 10 MB. The API allows 20 MB.
  // (In production Caddy sends /uploads straight to the API.)
  experimental: { proxyClientMaxBodySize: '21mb' },
  async rewrites() {
    // In production the edge proxy sends these straight to the API; the rewrites keep a single origin in development too.
    return [
      { source: '/graphql', destination: apiUrl },
      { source: '/auth/:path*', destination: `${apiOrigin}/auth/:path*` },
      { source: '/uploads/:path*', destination: `${apiOrigin}/uploads/:path*` },
      // Agents connecting over MCP, and the OAuth metadata that tells them where to sign in (the API answers 404 unless MCP_ENABLED is set).
      { source: '/mcp', destination: `${apiOrigin}/mcp` },
      { source: '/.well-known/oauth-protected-resource', destination: `${apiOrigin}/.well-known/oauth-protected-resource` },
      { source: '/.well-known/oauth-protected-resource/:path*', destination: `${apiOrigin}/.well-known/oauth-protected-resource/:path*` },
      // One-click unsubscribe from reminder emails (RFC 8058): mail clients POST here. The person's own link goes to the page /reminders/unsubscribe.
      { source: '/reminders/one-click', destination: `${apiOrigin}/reminders/one-click` },
      // Private calendar feeds; the address itself is the key (docs/reminders.md).
      { source: '/calendar/:file', destination: `${apiOrigin}/calendar/:file` },
    ]
  },
  async redirects() {
    // Programs became categories and kept their ids, so old admin links still land on the same page.
    return [
      { source: '/admin/programs', destination: '/admin/categories', permanent: true },
      { source: '/admin/programs/:id', destination: '/admin/categories/:id', permanent: true },
      { source: '/admin/deadlines', destination: '/admin/schedules', permanent: true },
      // Roadmaps were at /programs/<slug> while Purratrix was only for universities; old links and bookmarks still work.
      { source: '/programs/:slug', destination: '/roadmaps/:slug', permanent: true },
    ]
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default config

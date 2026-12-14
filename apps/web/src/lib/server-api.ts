import { cookies, headers } from 'next/headers'
import { print } from 'graphql'
import type { TypedDocumentNode } from '@graphql-typed-document-node/core'

const API_URL = process.env.API_URL ?? 'http://localhost:4000/graphql'

/**
 * Runs a GraphQL operation against the API from a server component, forwarding the visitor's session cookie and address. Without the address,
 * every page render would share the web server's IP and its rate limit. The edge proxy discards client-sent X-Forwarded-For, and the API
 * trusts exactly one hop, so the address cannot be forged from outside.
 */
export async function serverQuery<TData, TVars extends Record<string, unknown>>(
  document: TypedDocumentNode<TData, TVars>,
  variables?: TVars,
): Promise<TData> {
  const [jar, incoming] = await Promise.all([cookies(), headers()])
  const forwardedFor = incoming.get('x-forwarded-for')
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: jar.toString(), ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}) },
    body: JSON.stringify({ query: print(document), variables }),
    cache: 'no-store',
  })
  const body = (await response.json()) as { data?: TData; errors?: { message: string }[] }
  if (body.errors?.length || !body.data) {
    throw new Error(body.errors?.map((e) => e.message).join('; ') ?? 'Empty response from API')
  }
  return body.data
}

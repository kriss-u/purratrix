import { cookies } from 'next/headers'
import { print } from 'graphql'
import type { TypedDocumentNode } from '@graphql-typed-document-node/core'

const API_URL = process.env.API_URL ?? 'http://localhost:4000/graphql'

/**
 * Runs a GraphQL operation against the API from a server component, forwarding the visitor's session cookie.
 */
export async function serverQuery<TData, TVars extends Record<string, unknown>>(
  document: TypedDocumentNode<TData, TVars>,
  variables?: TVars,
): Promise<TData> {
  const jar = await cookies()
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: jar.toString() },
    body: JSON.stringify({ query: print(document), variables }),
    cache: 'no-store',
  })
  const body = (await response.json()) as { data?: TData; errors?: { message: string }[] }
  if (body.errors?.length || !body.data) {
    throw new Error(body.errors?.map((e) => e.message).join('; ') ?? 'Empty response from API')
  }
  return body.data
}

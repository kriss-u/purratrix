'use client'

import { ApolloClient, ApolloNextAppProvider, InMemoryCache } from '@apollo/client-integration-nextjs'
import { HttpLink } from '@apollo/client'
import { ChakraProvider } from '@chakra-ui/react'
import { system } from '@/lib/system'

/**
 * Creates the browser Apollo client. It talks to the same origin, where nginx or the Next.js rewrite forwards /graphql.
 */
function makeClient() {
  return new ApolloClient({
    cache: new InMemoryCache(),
    link: new HttpLink({ uri: '/graphql', credentials: 'same-origin' }),
  })
}

/**
 * Wraps the app in the Chakra theme and the Apollo client.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ApolloNextAppProvider makeClient={makeClient}>
      <ChakraProvider value={system}>{children}</ChakraProvider>
    </ApolloNextAppProvider>
  )
}

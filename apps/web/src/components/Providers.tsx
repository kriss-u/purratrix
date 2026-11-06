'use client'

import { ApolloClient, ApolloNextAppProvider, InMemoryCache } from '@apollo/client-integration-nextjs'
import { HttpLink } from '@apollo/client'
import { ChakraProvider } from '@chakra-ui/react'
import { useEffect } from 'react'
import { EmotionRegistry } from '@/components/EmotionRegistry'
import { installTextMeasurer } from '@/lib/measure'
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
  // Text is measured with the page's real font once the browser has it, so wrapping matches what is drawn.
  useEffect(() => installTextMeasurer(), [])
  return (
    <ApolloNextAppProvider makeClient={makeClient}>
      <EmotionRegistry>
        <ChakraProvider value={system}>{children}</ChakraProvider>
      </EmotionRegistry>
    </ApolloNextAppProvider>
  )
}

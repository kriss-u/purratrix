import { Box, Button, Container, Flex } from '@chakra-ui/react'
import NextLink from 'next/link'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'
import { Logo } from './Logo'

const ViewerQuery = graphql(`
  query SiteHeaderViewer {
    viewer {
      email
    }
  }
`)

/**
 * The public top bar with the logo and main links. Shows the editor sign in entry to visitors, or a link to the editor to someone already signed in.
 */
export async function SiteHeader({ wide = false }: { wide?: boolean }) {
  const { viewer } = await serverQuery(ViewerQuery)
  return (
    <Box as="header" borderBottomWidth="1px" borderColor="gray.100" bg="white">
      <Container maxW={wide ? 'none' : '1280px'} px={wide ? '4' : '0'}>
        <Flex h="52px" align="center" justify="space-between">
          <Logo />
          <Button asChild size="sm" borderRadius="md">
            {viewer ? <NextLink href="/admin">Open editor</NextLink> : <NextLink href="/admin/login">Editor sign in</NextLink>}
          </Button>
        </Flex>
      </Container>
    </Box>
  )
}

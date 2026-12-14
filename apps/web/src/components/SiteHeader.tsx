import { Box, Button, Container, Flex } from '@chakra-ui/react'
import NextLink from 'next/link'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'
import { Logo } from './Logo'
import { AccountMenu } from './AccountMenu'
import { TimeZoneSync } from './TimeZoneSync'

const ViewerQuery = graphql(`
  query SiteHeaderViewer {
    viewer {
      email
      name
      permissions
      timeZone
    }
  }
`)

/**
 * The public top bar with the logo and main links. Visitors get sign in and sign up; anyone signed in gets their account menu, and people who can
 * edit also get a link to the editor.
 */
export async function SiteHeader({ wide = false }: { wide?: boolean }) {
  const { viewer } = await serverQuery(ViewerQuery)
  return (
    <Box as="header" borderBottomWidth="1px" borderColor="gray.100" bg="white">
      <Container maxW={wide ? 'none' : '1280px'} px={wide ? '4' : '0'}>
        <Flex h="52px" align="center" justify="space-between">
          <Logo />
          <Flex align="center" gap="2">
            {viewer ? (
              <>
                {viewer.permissions.includes('content:write') && (
                  <Button asChild size="sm" variant="ghost" borderRadius="md"><NextLink href="/admin">Open editor</NextLink></Button>
                )}
                <AccountMenu name={viewer.name} email={viewer.email} permissions={viewer.permissions} />
                {!viewer.timeZone && <TimeZoneSync />}
              </>
            ) : (
              <>
                <Button asChild size="sm" variant="ghost" borderRadius="md"><NextLink href="/signin">Sign in</NextLink></Button>
                <Button asChild size="sm" borderRadius="md"><NextLink href="/signup">Create account</NextLink></Button>
              </>
            )}
          </Flex>
        </Flex>
      </Container>
    </Box>
  )
}

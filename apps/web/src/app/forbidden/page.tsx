import { Button, Container, Flex, Heading, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

/** Shown to someone signed in who opened a page their roles do not allow. */
export default function ForbiddenPage() {
  return (
    <Flex direction="column" minH="100vh">
      <SiteHeader />
      <Container maxW="640px" px="4" pt="16" flex="1">
        <Heading as="h1" fontSize="3xl" mb="3">You don&apos;t have access to this page</Heading>
        <Text color="gray.600" mb="6">Your account doesn&apos;t have the role this page needs. Ask an administrator if you think it should.</Text>
        <Button asChild><NextLink href="/">Go to the home page</NextLink></Button>
      </Container>
      <SiteFooter />
    </Flex>
  )
}

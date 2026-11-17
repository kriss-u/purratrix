import { Box, Flex, Heading, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { redirect } from 'next/navigation'
import { LoginForm } from '@/components/LoginForm'
import { Logo } from '@/components/Logo'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const SessionQuery = graphql(`
  query LoginSession {
    viewer {
      email
      role
    }
  }
`)

export const dynamic = 'force-dynamic'

const GLANCE = [
  ['Choose a program', 'Your degree'],
  ['Apply with the Common App', 'Dec 1 priority'],
  ['Check the test score rule', 'GPA under 3.5'],
  ['Plan your step after campus', 'Career'],
]

/**
 * Editor sign in page laid out like the hi-fi AUTH-01 screen. Someone who is already signed in is sent on to the admin instead.
 */
export default async function LoginPage() {
  const session = await serverQuery(SessionQuery).catch(() => null)
  if (session?.viewer?.role === 'editor') redirect('/admin')
  return (
    <>
      <Box borderBottomWidth="1px" borderColor="gray.100">
        <Flex maxW="1280px" mx="auto" h="71px" align="center" justify="space-between">
          <Logo />
          <NextLink href="/">Back to home</NextLink>
        </Flex>
      </Box>
      <Flex maxW="1056px" mx="auto" minH="calc(100vh - 71px)" align="center" justify="space-between" gap="16" py="16" direction={{ base: 'column', lg: 'row' }}>
        <Box maxW="480px">
          <Heading as="h2" fontSize="4xl" fontWeight="bold" lineHeight="1.15" letterSpacing="-0.02em">
            From first interest<br />to first job
          </Heading>
          <Text color="gray.600" fontSize="lg" mt="5">
            One ordered path through LSU, from application to career, with deadlines and official links in one place.
          </Text>
          <Box mt="6" borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" p="6">
            <Text fontSize="xs" fontWeight="semibold" letterSpacing="0.06em" color="gray.700" mb="3">YOUR PATH, AT A GLANCE</Text>
            {GLANCE.map(([label, note], i) => (
              <Flex key={label} align="center" py="2" gap="3">
                <Flex w="28px" h="28px" borderRadius="full" align="center" justify="center" fontSize="sm" fontWeight="semibold">{i + 1}</Flex>
                <Text flex="1">{label}</Text>
                <Text fontSize="sm" color="gray.600">{note}</Text>
              </Flex>
            ))}
          </Box>
        </Box>
        <LoginForm />
      </Flex>
    </>
  )
}

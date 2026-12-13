import { Box, Container, Flex, Heading, Text } from '@chakra-ui/react'
import type { Answers } from '@purratrix/graph-core'
import { redirect } from 'next/navigation'
import { ProfileForm } from '@/components/ProfileForm'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { graphql } from '@/gql'
import { initials } from '@/lib/initials'
import { serverQuery } from '@/lib/server-api'

const ProfileQuery = graphql(`
  query Profile {
    viewer {
      email
      name
      role
      answers
    }
  }
`)

export const dynamic = 'force-dynamic'

const card = { borderWidth: '1px', borderColor: 'gray.100', borderRadius: 'xl', boxShadow: 'sm', bg: 'white' } as const

/**
 * Settings, laid out like the hi-fi PROF-01 screen: who the student is, and "My plan", the answers that decide which steps of a roadmap apply to them.
 */
export default async function ProfilePage() {
  const { viewer } = await serverQuery(ProfileQuery)
  if (!viewer) redirect('/signin?next=/profile')
  if (viewer.role === 'editor') redirect('/admin')
  return (
    <Flex direction="column" minH="100vh">
      <SiteHeader />
      <Container maxW="1000px" px="4" pt="12" flex="1">
        <Heading as="h1" fontSize="3xl" fontWeight="bold" mb="8">Settings</Heading>
        <Flex {...card} p="6" align="center" gap="4" mb="6">
          <Flex w="56px" h="56px" borderRadius="full" bg="black" color="white" align="center" justify="center" fontWeight="semibold" aria-hidden>
            {initials(viewer.name, viewer.email)}
          </Flex>
          <Box>
            <Text fontSize="lg" fontWeight="semibold">{viewer.name || viewer.email}</Text>
            <Text color="gray.600">{viewer.email}</Text>
          </Box>
        </Flex>
        <Box {...card} p="6" mb="6">
          <Heading as="h2" fontSize="lg" fontWeight="semibold">My plan</Heading>
          <Text color="gray.600" mt="2" mb="5">These answers build your roadmap. Change them any time.</Text>
          <ProfileForm initial={viewer.answers as Answers} />
        </Box>
      </Container>
      <SiteFooter />
    </Flex>
  )
}

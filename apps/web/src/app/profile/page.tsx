import { Container, Flex, Heading, Text } from '@chakra-ui/react'
import type { Answers } from '@ecm/graph-core'
import { redirect } from 'next/navigation'
import { ProfileForm } from '@/components/ProfileForm'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const ProfileQuery = graphql(`
  query Profile {
    viewer {
      email
      role
      answers
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * A student's profile: their email and what they have told us, which they can change at any time. Roadmaps use these answers to show only what applies.
 */
export default async function ProfilePage() {
  const { viewer } = await serverQuery(ProfileQuery)
  if (!viewer) redirect('/signin?next=/profile')
  if (viewer.role === 'editor') redirect('/admin')
  return (
    <Flex direction="column" minH="100vh">
      <SiteHeader />
      <Container maxW="640px" px="4" pt="16" flex="1">
        <Heading as="h1" fontSize="3xl" fontWeight="bold">Your profile</Heading>
        <Text color="gray.600" mt="1" mb="8">{viewer.email}</Text>
        <Heading as="h2" fontSize="lg" mb="1">About you</Heading>
        <Text color="gray.600" fontSize="sm" mb="5">Roadmaps use these answers to fade the steps that are not for you. Nothing here is required.</Text>
        <ProfileForm initial={viewer.answers as Answers} />
      </Container>
      <SiteFooter />
    </Flex>
  )
}

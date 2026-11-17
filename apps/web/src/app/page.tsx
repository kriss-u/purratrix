import { Container, Flex, Heading, Text } from '@chakra-ui/react'
import { ProgramGrid } from '@/components/ProgramGrid'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const ProgramsQuery = graphql(`
  query HomePrograms {
    programCards {
      id
      name
      abbreviation
      college
      status
      levels {
        key
        name
        status
        roadmaps {
          slug
          title
        }
      }
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * Home page: a short pitch and a card for every program with a roadmap or announced as coming soon.
 */
export default async function HomePage() {
  const { programCards } = await serverQuery(ProgramsQuery)
  return (
    <Flex direction="column" minH="100vh">
      <SiteHeader />
      <Container maxW="1280px" px="0" pt="16" flex="1">
        <Heading as="h1" fontSize="5xl" fontWeight="bold" letterSpacing="-0.02em" maxW="640px" lineHeight="1.1">
          From first interest to first job
        </Heading>
        <Text mt="5" fontSize="xl" color="gray.600" maxW="620px">
          One ordered path through LSU, from application to career, with deadlines and official links in one place.
        </Text>
        <Heading as="h2" fontSize="2xl" mt="16" mb="5">
          Browse programs
        </Heading>
        <ProgramGrid programs={programCards} />
      </Container>
      <SiteFooter />
    </Flex>
  )
}

import { Box, Container, Grid, Heading, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const RoadmapsQuery = graphql(`
  query HomeRoadmaps {
    roadmaps {
      id
      slug
      title
      program
      degree
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * Home page: a short pitch and a card for every published roadmap.
 */
export default async function HomePage() {
  const { roadmaps } = await serverQuery(RoadmapsQuery)
  return (
    <>
      <SiteHeader />
      <Container maxW="1280px" px="0" pt="16">
        <Heading as="h1" fontSize="5xl" fontWeight="bold" letterSpacing="-0.02em" maxW="640px" lineHeight="1.1">
          From first interest to first job
        </Heading>
        <Text mt="5" fontSize="xl" color="gray.600" maxW="620px">
          One ordered path through LSU, from application to career, with deadlines and official links in one place.
        </Text>
        <Heading as="h2" id="how-it-works" fontSize="2xl" mt="16" mb="5">
          Choose a program
        </Heading>
        <Grid templateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }} gap="5">
          {roadmaps.map((r) => (
            <NextLink key={r.id} href={`/programs/${r.slug}`}>
              <Box borderWidth="1px" borderColor="gray.200" borderRadius="lg" p="6" boxShadow="sm" _hover={{ boxShadow: 'md', borderColor: 'black' }}>
                <Text fontSize="sm" color="gray.600">{r.degree}</Text>
                <Text fontSize="xl" fontWeight="semibold" mt="1">{r.program}</Text>
                <Text mt="4" fontWeight="medium" textDecoration="underline">View roadmap</Text>
              </Box>
            </NextLink>
          ))}
          {roadmaps.length === 0 && <Text color="gray.600">No roadmaps are published yet.</Text>}
        </Grid>
      </Container>
      <SiteFooter />
    </>
  )
}

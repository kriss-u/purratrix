import { Box, Container, Flex, Grid, Heading, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { CopyToIcon } from '@/components/editor/icons'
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
          Browse roadmaps
        </Heading>
        <Grid templateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }} gap="5">
          {roadmaps.map((r) => (
            <Box key={r.id} borderWidth="1px" borderColor="gray.200" borderRadius="lg" p="6">
              <Text fontSize="sm" color="gray.600">{r.degree}</Text>
              <Text fontSize="xl" fontWeight="semibold" mt="1">{r.program}</Text>
              <NextLink href={`/programs/${r.slug}`} aria-label={`View roadmap: ${r.program}, ${r.degree}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 16, fontWeight: 500, textDecoration: 'underline' }}>
                View roadmap
                <CopyToIcon />
              </NextLink>
            </Box>
          ))}
          {roadmaps.length === 0 && <Text color="gray.600">No roadmaps are published yet.</Text>}
        </Grid>
      </Container>
      <SiteFooter />
    </Flex>
  )
}

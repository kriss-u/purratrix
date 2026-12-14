import { Container, Flex, Heading, Text } from '@chakra-ui/react'
import { labelsWith } from '@purratrix/graph-core'
import { CategoryGrid } from '@/components/CategoryGrid'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const HomeQuery = graphql(`
  query HomeCategories {
    labels
    categoryCards {
      id
      name
      abbreviation
      context
      top
      status
      rows {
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

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

/**
 * Home page: a short pitch and a card for every category with a roadmap or announced as coming soon.
 */
export default async function HomePage() {
  const { categoryCards, labels: stored } = await serverQuery(HomeQuery)
  const labels = labelsWith(stored as Record<string, unknown>)
  return (
    <Flex direction="column" minH="100vh">
      <SiteHeader />
      <Container maxW="1280px" px="0" pt="16" flex="1">
        <Heading as="h1" fontSize="5xl" fontWeight="bold" letterSpacing="-0.02em" maxW="640px" lineHeight="1.1">
          From first step to finish line
        </Heading>
        <Text mt="5" fontSize="xl" color="gray.600" maxW="620px">
          Every step of a process as one ordered map, with deadlines and official links in one place.
        </Text>
        <Heading as="h2" fontSize="2xl" mt="16" mb="5">
          {labels.browse}
        </Heading>
        <CategoryGrid cards={categoryCards} labels={labels} />
      </Container>
      <SiteFooter />
    </Flex>
  )
}

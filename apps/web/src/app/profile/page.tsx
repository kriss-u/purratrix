import { Box, Container, Flex, Heading, Stack, Text } from '@chakra-ui/react'
import type { Answers } from '@purratrix/graph-core'
import { redirect } from 'next/navigation'
import { signInHref } from '@/lib/auth'
import { ProfileForm } from '@/components/ProfileForm'
import { CalendarFeedField } from '@/components/CalendarFeedField'
import { ReminderDaysField } from '@/components/ReminderDaysField'
import { TimeZoneField } from '@/components/TimeZoneField'
import { toAttributes } from '@/lib/attributes'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { graphql } from '@/gql'
import { initials } from '@/lib/initials'
import { serverQuery } from '@/lib/server-api'

const ProfileQuery = graphql(`
  query Profile {
    attributes {
      ...AttributeFields
    }
    viewer {
      email
      name
      answers
      timeZone
      siteTimeZone
      reminderDays
      hasCalendarFeed
    }
    remindersAvailable
    reminderHour
  }
`)

/** Rendered on every request, since what it shows depends on who is signed in and on data that changes. */
export const dynamic = 'force-dynamic'

const card = { borderWidth: '1px', borderColor: 'gray.100', borderRadius: 'xl', boxShadow: 'sm', bg: 'white' } as const

/**
 * Settings, laid out like the hi-fi PROF-01 screen: who the student is, and "My plan", the answers that decide which steps of a roadmap apply to them.
 */
export default async function ProfilePage() {
  const { viewer, attributes, remindersAvailable, reminderHour } = await serverQuery(ProfileQuery)
  if (!viewer) redirect(signInHref('/profile'))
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
          <ProfileForm initial={viewer.answers as Answers} attributes={toAttributes(attributes)} />
        </Box>
        <Box {...card} p="6" mb="6">
          <Heading as="h2" fontSize="lg" fontWeight="semibold" mb="4">Dates</Heading>
          <Stack gap="6">
            <TimeZoneField initial={viewer.timeZone ?? null} siteZone={viewer.siteTimeZone} />
            {remindersAvailable && <ReminderDaysField initial={viewer.reminderDays} hour={reminderHour} />}
            <CalendarFeedField initial={viewer.hasCalendarFeed} />
          </Stack>
        </Box>
      </Container>
      <SiteFooter />
    </Flex>
  )
}

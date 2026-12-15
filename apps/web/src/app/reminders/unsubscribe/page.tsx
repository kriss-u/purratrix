import { Container, Flex } from '@chakra-ui/react'
import type { Metadata } from 'next'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { UnsubscribeForm } from '@/components/UnsubscribeForm'

/** Rendered on every request: the token is in the address. */
export const dynamic = 'force-dynamic'

/** The token is in the address, so it is never sent on to another site. */
export const metadata: Metadata = { title: 'Stop reminders', referrer: 'no-referrer', robots: { index: false, follow: false } }

/**
 * Where a reminder email's "Stop reminders" link goes. Opening it changes nothing, because mail scanners open links too; the person presses the
 * button. It works without signing in, since the link can only turn reminders off.
 */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { t } = await searchParams
  return (
    <Flex direction="column" minH="100vh">
      <SiteHeader />
      <Container maxW="640px" px="4" pt="16" flex="1">
        <UnsubscribeForm token={typeof t === 'string' ? t : ''} />
      </Container>
      <SiteFooter />
    </Flex>
  )
}

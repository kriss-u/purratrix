import { Flex } from '@chakra-ui/react'
import { redirect } from 'next/navigation'
import { SiteHeader } from '@/components/SiteHeader'
import { StudentAuthForm, safeNext } from '@/components/StudentAuthForm'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const SessionQuery = graphql(`
  query SignUpSession {
    viewer {
      role
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * The student sign up page. Someone who is already signed in is sent on to where they were going.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  const session = await serverQuery(SessionQuery).catch(() => null)
  if (session?.viewer) redirect(session.viewer.role === 'editor' ? '/admin' : safeNext(next))
  return (
    <Flex direction="column" minH="100vh">
      <SiteHeader />
      <Flex flex="1" align="center" justify="center" px="4" py="16">
        <StudentAuthForm mode="signup" next={next} />
      </Flex>
    </Flex>
  )
}

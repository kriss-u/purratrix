import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/AuthShell'
import { StudentAuthForm, safeNext } from '@/components/StudentAuthForm'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const SessionQuery = graphql(`
  query SignInSession {
    viewer {
      role
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * The student sign in page, laid out like the hi-fi AUTH-01 screen. Someone who is already signed in is sent on to where they were going.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  const session = await serverQuery(SessionQuery).catch(() => null)
  if (session?.viewer) redirect(session.viewer.role === 'editor' ? '/admin' : safeNext(next))
  return (
    <AuthShell>
      <StudentAuthForm mode="signin" next={next} />
    </AuthShell>
  )
}

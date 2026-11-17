import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/AuthShell'
import { LoginForm } from '@/components/LoginForm'
import { graphql } from '@/gql'
import { serverQuery } from '@/lib/server-api'

const SessionQuery = graphql(`
  query LoginSession {
    viewer {
      email
      role
    }
  }
`)

export const dynamic = 'force-dynamic'

/**
 * Editor sign in page laid out like the hi-fi AUTH-01 screen. Someone who is already signed in as an editor is sent on to the admin instead.
 */
export default async function LoginPage() {
  const session = await serverQuery(SessionQuery).catch(() => null)
  if (session?.viewer?.role === 'editor') redirect('/admin')
  return (
    <AuthShell>
      <LoginForm />
    </AuthShell>
  )
}

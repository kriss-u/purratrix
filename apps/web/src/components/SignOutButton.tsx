'use client'

import { Button } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useRouter } from 'next/navigation'
import { graphql } from '@/gql'

const SignOutMutation = graphql(`
  mutation SignOut {
    signOut
  }
`)

/**
 * Ends the session and goes to `to`: the editor sign in page unless told otherwise.
 */
export function SignOutButton({ to = '/admin/login' }: { to?: string }) {
  const router = useRouter()
  const [signOut, { loading }] = useMutation(SignOutMutation)
  return (
    <Button
      size="sm"
      variant="outline"
      loading={loading}
      onClick={async () => {
        await signOut()
        router.replace(to)
        router.refresh()
      }}
    >
      Sign out
    </Button>
  )
}

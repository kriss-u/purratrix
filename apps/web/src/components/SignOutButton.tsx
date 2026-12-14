'use client'

import { Button } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { graphql } from '@/gql'

const SignOutMutation = graphql(`
  mutation SignOut {
    signOut
  }
`)

/**
 * Ends the session, then goes to the identity provider's end-session page so its session ends too (or home, if it has none).
 */
export function SignOutButton() {
  const [signOut, { loading }] = useMutation(SignOutMutation)
  return (
    <Button
      size="sm"
      variant="outline"
      loading={loading}
      onClick={async () => {
        const result = await signOut().catch(() => null)
        window.location.assign(result?.data?.signOut ?? '/')
      }}
    >
      Sign out
    </Button>
  )
}

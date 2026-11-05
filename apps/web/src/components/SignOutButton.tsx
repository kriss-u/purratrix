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
 * Ends the editor session and returns to the sign in page.
 */
export function SignOutButton() {
  const router = useRouter()
  const [signOut, { loading }] = useMutation(SignOutMutation)
  return (
    <Button
      size="sm"
      variant="outline"
      loading={loading}
      onClick={async () => {
        await signOut()
        router.replace('/admin/login')
        router.refresh()
      }}
    >
      Sign out
    </Button>
  )
}

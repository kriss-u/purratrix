'use client'

import { Button, Heading, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import NextLink from 'next/link'
import { graphql } from '@/gql'

const UnsubscribeMutation = graphql(`
  mutation UnsubscribeReminders($token: String!) {
    unsubscribeReminders(token: $token)
  }
`)

/** What the unsubscribe form needs. */
export type UnsubscribeFormProps = {
  /** The token from the email's link. */
  token: string
}

/** Asks before turning reminders off, then says it's done. The server answers the same for any token, so this does too. */
export function UnsubscribeForm({ token }: UnsubscribeFormProps) {
  const [unsubscribe, { data, loading, error }] = useMutation(UnsubscribeMutation)
  if (data?.unsubscribeReminders)
    return (
      <>
        <Heading as="h1" fontSize="3xl" mb="3">Reminders are off</Heading>
        <Text color="gray.600" mb="6">You won’t get these reminders any more. To have them again, turn on “Email me before deadlines” on the roadmap.</Text>
        <Button asChild variant="outline"><NextLink href="/">Go to the home page</NextLink></Button>
      </>
    )
  return (
    <>
      <Heading as="h1" fontSize="3xl" mb="3">Stop deadline reminders?</Heading>
      <Text color="gray.600" mb="6">You’ll stop getting the reminder emails this link came with. Your roadmaps and progress stay as they are.</Text>
      <Button loading={loading} disabled={!token} onClick={() => void unsubscribe({ variables: { token } }).catch(() => {})}>Stop reminders</Button>
      {error && <Text role="alert" fontSize="sm" color="red.700" mt="3">Could not do that. Try again.</Text>}
      {!token && <Text fontSize="sm" color="gray.600" mt="3">This link is incomplete. Use the link in the email.</Text>}
    </>
  )
}

import { Box, Button, Heading, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/AuthShell'
import { signInHref } from '@/lib/auth'

/** What went wrong, by the code the API's sign-in callback sends. Codes only: nothing from the URL is shown as text. */
const PROBLEMS: Record<string, string> = {
  expired: 'That sign-in took too long or was opened in another browser. Try again.',
  cancelled: 'Sign-in was cancelled.',
  provider: 'The identity provider sent an answer we could not accept. Try again, and ask an administrator if it keeps happening.',
  no_email: 'Your identity provider did not share an email address, which an account needs.',
  invalid_email: 'Your identity provider sent an email address that is not valid.',
  unverified_email: 'Verify your email address first (look for the message from the sign-in page), then sign in again.',
  email_in_use: 'Another sign-in method already uses this email address. Sign in with that one.',
  disabled: 'This account has been disabled. Ask an administrator.',
}

/**
 * Sign-in happens at the identity provider. This page only starts it, or explains why the last attempt failed and offers to try again.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams
  if (!error) redirect(signInHref(next))
  return (
    <AuthShell>
      <Box maxW="420px" w="full">
        <Heading as="h1" fontSize="2xl" mb="3">Could not sign you in</Heading>
        <Text role="alert" color="gray.700" mb="6">{PROBLEMS[error] ?? PROBLEMS.provider}</Text>
        <Button asChild size="lg"><NextLink href={signInHref(next)}>Try again</NextLink></Button>
      </Box>
    </AuthShell>
  )
}

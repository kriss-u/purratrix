'use client'

import { Box, Button, Checkbox, Field, Heading, Input, Stack, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'

const SignInMutation = graphql(`
  mutation StudentSignIn($email: String!, $password: String!) {
    signIn(email: $email, password: $password) {
      email
      role
    }
  }
`)

const SignUpMutation = graphql(`
  mutation StudentSignUp($name: String!, $email: String!, $password: String!) {
    signUp(name: $name, email: $email, password: $password) {
      email
      role
    }
  }
`)

/** Only paths on this site are followed after signing in, so a crafted link cannot send someone elsewhere. */
export function safeNext(next: string | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/'
}

/**
 * Sign in or create an account. Asks only for an email and a password: everything else is asked later, when a roadmap needs it.
 */
export function StudentAuthForm({ mode, next }: { mode: 'signin' | 'signup'; next?: string }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signIn, signInState] = useMutation(SignInMutation)
  const [signUp, signUpState] = useMutation(SignUpMutation)
  const state = mode === 'signin' ? signInState : signUpState
  const target = safeNext(next)
  const other = `${mode === 'signin' ? '/signup' : '/signin'}${next ? `?next=${encodeURIComponent(next)}` : ''}`

  return (
    <Box
      as="form"
      bg="white"
      borderWidth="1px"
      borderColor="gray.100"
      borderRadius="2xl"
      boxShadow="lg"
      p="10"
      w="full"
      maxW="480px"
      onSubmit={async (e: React.FormEvent) => {
        e.preventDefault()
        const result = await (mode === 'signin' ? signIn({ variables: { email, password } }) : signUp({ variables: { name, email, password } })).catch(() => null)
        if (!result?.data) return
        const role = 'signIn' in result.data ? result.data.signIn.role : result.data.signUp.role
        router.replace(role === 'editor' ? '/admin' : target)
        router.refresh()
      }}
    >
      <Heading as="h1" fontSize="2xl" fontWeight="bold">{mode === 'signin' ? 'Sign in' : 'Create account'}</Heading>
      <Text color="gray.600" mt="1" mb="6">
        {mode === 'signin' ? 'Pick up where you left off.' : 'Save your answers and see your own roadmap.'}
      </Text>
      <Stack gap="5">
        {mode === 'signup' && (
          <Field.Root>
            <Field.Label fontWeight="medium">Name</Field.Label>
            <Input autoComplete="name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} borderColor="gray.400" maxLength={100} required />
          </Field.Root>
        )}
        <Field.Root>
          <Field.Label fontWeight="medium">Email</Field.Label>
          <Input type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} borderColor="gray.400" required />
        </Field.Root>
        <Field.Root>
          <Field.Label fontWeight="medium">Password</Field.Label>
          <Input type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder={mode === 'signin' ? 'Enter your password' : 'Create a password'} minLength={mode === 'signup' ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} borderColor="gray.400" required />
          {mode === 'signup' && <Field.HelperText>Use at least 8 characters, and a password you do not use anywhere else.</Field.HelperText>}
        </Field.Root>
        {mode === 'signup' && (
          <Checkbox.Root checked={agreed} onCheckedChange={(e) => setAgreed(!!e.checked)} required>
            <Checkbox.HiddenInput />
            <Checkbox.Control />
            <Checkbox.Label fontSize="sm" fontWeight="normal">I understand this is a student project, not run by LSU.</Checkbox.Label>
          </Checkbox.Root>
        )}
        {state.error && (
          <Box role="alert" borderWidth="1px" borderColor="red.600" bg="red.50" borderRadius="md" p="3" display="flex" gap="2" alignItems="center" fontSize="sm" color="red.800">
            <Box as="span" aria-hidden fontWeight="bold">!</Box>
            {mode === 'signin' ? 'Wrong email or password. Try again.' : state.error.message}
          </Box>
        )}
        <Button type="submit" loading={state.loading} disabled={mode === 'signup' && !agreed} size="lg">{mode === 'signin' ? 'Sign in' : 'Create account'}</Button>
        <Text fontSize="sm" color="gray.600" textAlign="center">
          {mode === 'signin' ? 'New here? ' : 'Already have an account? '}
          <NextLink href={other} style={{ textDecoration: 'underline', fontWeight: 500 }}>{mode === 'signin' ? 'Create an account' : 'Sign in'}</NextLink>
        </Text>
      </Stack>
    </Box>
  )
}

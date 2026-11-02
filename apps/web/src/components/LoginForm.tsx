'use client'

import { Box, Button, Field, Heading, Input, Stack, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'

const SignInMutation = graphql(`
  mutation SignIn($email: String!, $password: String!) {
    signIn(email: $email, password: $password) {
      email
      role
    }
  }
`)

/**
 * Editor sign in card matching the hi-fi sign in screen. Shows an error with an icon and words on failure.
 */
export function LoginForm() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signIn, { loading, error }] = useMutation(SignInMutation)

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
        const result = await signIn({ variables: { email, password } }).catch(() => null)
        if (result?.data) router.push('/admin')
      }}
    >
      <Heading as="h1" fontSize="2xl" fontWeight="bold">Sign in</Heading>
      <Text color="gray.600" mt="1" mb="6">Editors only. Sign in to build and publish roadmaps.</Text>
      <Stack gap="5">
        <Field.Root>
          <Field.Label fontWeight="medium">Email</Field.Label>
          <Input type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} borderColor="gray.400" required />
        </Field.Root>
        <Field.Root>
          <Field.Label fontWeight="medium">Password</Field.Label>
          <Input type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} borderColor="gray.400" required />
        </Field.Root>
        {error && (
          <Box role="alert" borderWidth="1px" borderColor="red.600" bg="red.50" borderRadius="md" p="3" display="flex" gap="2" alignItems="center" fontSize="sm" color="red.800">
            <Box as="span" aria-hidden fontWeight="bold">!</Box>
            Wrong email or password. Try again.
          </Box>
        )}
        <Button type="submit" bg="black" color="white" _hover={{ bg: 'gray.800' }} loading={loading} size="lg">
          Sign in
        </Button>
      </Stack>
    </Box>
  )
}

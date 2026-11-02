'use client'

import { Button, Dialog, Field, Input, Portal, Stack } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'

const CreateRoadmapMutation = graphql(`
  mutation CreateRoadmap($title: String!, $program: String!, $degree: String!) {
    createRoadmap(title: $title, program: $program, degree: $degree) {
      id
    }
  }
`)

/**
 * The New roadmap dialog: asks for program and degree, creates an empty draft and opens the editor.
 */
export function NewRoadmapDialog() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [program, setProgram] = useState('')
  const [degree, setDegree] = useState('')
  const [create, { loading, error }] = useMutation(CreateRoadmapMutation)

  return (
    <>
      <Button bg="black" color="white" _hover={{ bg: 'gray.800' }} onClick={() => setOpen(true)}>
        New roadmap
      </Button>
      <Dialog.Root open={open} onOpenChange={(e) => setOpen(e.open)}>
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content
              as="form"
              onSubmit={async (e: React.FormEvent) => {
                e.preventDefault()
                const result = await create({ variables: { title: `${program} roadmap`, program, degree } }).catch(() => null)
                const id = result?.data?.createRoadmap.id
                if (id) router.push(`/admin/roadmaps/${id}`)
              }}
            >
              <Dialog.Header>
                <Dialog.Title>New roadmap</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Stack gap="4">
                  <Field.Root required>
                    <Field.Label>Program</Field.Label>
                    <Input value={program} onChange={(e) => setProgram(e.target.value)} placeholder="Computer Science" borderColor="gray.400" />
                  </Field.Root>
                  <Field.Root required>
                    <Field.Label>Degree</Field.Label>
                    <Input value={degree} onChange={(e) => setDegree(e.target.value)} placeholder="Master's" borderColor="gray.400" />
                  </Field.Root>
                  {error && <Field.ErrorText>Could not create the roadmap. Try again.</Field.ErrorText>}
                </Stack>
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" bg="black" color="white" loading={loading}>Create and open editor</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  )
}

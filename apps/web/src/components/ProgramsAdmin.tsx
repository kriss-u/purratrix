'use client'

import { Badge, Box, Button, Dialog, Field, Flex, Input, Portal, Stack, Table, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'

const SaveProgramMutation = graphql(`
  mutation SaveProgram($id: ID, $name: String!) {
    saveProgram(id: $id, name: $name) {
      id
    }
  }
`)

const CloneProgramMutation = graphql(`
  mutation CloneProgram($id: ID!, $name: String!) {
    cloneProgram(id: $id, name: $name) {
      id
    }
  }
`)

const ArchiveProgramMutation = graphql(`
  mutation ArchiveProgram($id: ID!) {
    archiveProgram(id: $id)
  }
`)

export type ProgramRow = { id: string; slug: string; name: string; state: string; inUse: number }

type Draft = { id: string | null; name: string; cloneOf?: ProgramRow }

/**
 * The list of programs, with the number of roadmaps in each. Add, rename, archive and restore from here.
 */
export function ProgramsAdmin({ programs }: { programs: ProgramRow[] }) {
  const router = useRouter()
  const [save, saving] = useMutation(SaveProgramMutation)
  const [clone, cloning] = useMutation(CloneProgramMutation)
  const [archive] = useMutation(ArchiveProgramMutation)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)
  const active = programs.filter((p) => p.state === 'active')
  const archived = programs.filter((p) => p.state !== 'active')
  const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

  const submit = async () => {
    if (!draft) return
    setError(null)
    try {
      if (draft.cloneOf) await clone({ variables: { id: draft.cloneOf.id, name: draft.name } })
      else await save({ variables: { id: draft.id, name: draft.name } })
      setDraft(null)
      router.refresh()
    } catch (e) {
      setError(messageOf(e))
    }
  }

  const run = async (action: () => Promise<unknown>) => {
    setPageError(null)
    try {
      await action()
      router.refresh()
    } catch (e) {
      setPageError(messageOf(e))
    }
  }

  return (
    <Stack gap="6">
      <Flex justify="flex-end">
        <Button onClick={() => { setError(null); setDraft({ id: null, name: '' }) }}>Add a program</Button>
      </Flex>

      {pageError && <Text role="alert" color="fg.error" fontSize="sm">{pageError}</Text>}

      <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflow="hidden">
        <Table.Root size="lg">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader pl="6" fontWeight="medium" color="gray.700">Program</Table.ColumnHeader>
              <Table.ColumnHeader fontWeight="medium" color="gray.700">Roadmaps</Table.ColumnHeader>
              <Table.ColumnHeader />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {active.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={3} pl="6" color="gray.700">No programs yet. Add one to start a roadmap.</Table.Cell>
              </Table.Row>
            )}
            {active.map((p) => (
              <Table.Row key={p.id}>
                <Table.Cell pl="6" fontWeight="semibold">{p.name}</Table.Cell>
                <Table.Cell color="gray.700">{p.inUse}</Table.Cell>
                <Table.Cell textAlign="end" pr="6">
                  <Flex gap="2" justify="flex-end">
                    <Button size="sm" variant="outline" onClick={() => { setError(null); setDraft({ id: p.id, name: p.name }) }}>Rename</Button>
                    <Button size="sm" variant="ghost" title="Copy this program and all of its roadmaps under a new name" onClick={() => { setError(null); setDraft({ id: null, name: `${p.name} (copy)`, cloneOf: p }) }}>Clone</Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title={p.inUse > 0 ? 'Roadmaps still belong to this program, so it cannot be archived yet' : 'Stop offering this program'}
                      onClick={() => void run(() => archive({ variables: { id: p.id } }))}
                    >
                      Archive
                    </Button>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      </Box>

      {archived.length > 0 && (
        <Box>
          <Text fontWeight="semibold" mb="2">Archived</Text>
          <Stack gap="2">
            {archived.map((p) => (
              <Flex key={p.id} align="center" gap="3">
                <Text>{p.name}</Text>
                <Badge variant="outline">Archived</Badge>
                <Button size="xs" variant="outline" onClick={() => void run(() => save({ variables: { id: p.id, name: p.name } }))}>Restore</Button>
              </Flex>
            ))}
          </Stack>
        </Box>
      )}

      <Dialog.Root open={draft !== null} onOpenChange={(e) => !e.open && setDraft(null)}>
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content
              as="form"
              onSubmit={(e: React.FormEvent) => {
                e.preventDefault()
                void submit()
              }}
            >
              <Dialog.Header>
                <Dialog.Title>{draft?.cloneOf ? `Clone ${draft.cloneOf.name}` : draft?.id ? 'Rename the program' : 'Add a program'}</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                {draft && (
                  <Stack gap="3">
                    <Field.Root required>
                      <Field.Label>Name</Field.Label>
                      <Input value={draft.name} placeholder="Computer Science" onChange={(e) => setDraft({ ...draft, name: e.target.value })} borderColor="gray.400" />
                      {draft.cloneOf && <Field.HelperText fontSize="xs">Copies its {draft.cloneOf.inUse} roadmap{draft.cloneOf.inUse === 1 ? '' : 's'} as unpublished drafts, with the same degree levels, terms and deadline dates.</Field.HelperText>}
                      {draft.id && <Field.HelperText fontSize="xs">Its roadmaps show the new name straight away. Their web addresses do not change.</Field.HelperText>}
                    </Field.Root>
                    {error && <Text role="alert" color="fg.error" fontSize="sm">{error}</Text>}
                  </Stack>
                )}
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" type="button" onClick={() => setDraft(null)}>Cancel</Button>
                <Button type="submit" loading={saving.loading || cloning.loading} disabled={!draft?.name.trim()}>Save</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Stack>
  )
}

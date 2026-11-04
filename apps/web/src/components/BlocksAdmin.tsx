'use client'

import { Badge, Box, Button, Dialog, Field, Flex, Input, Portal, Stack, Table, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'

const CreateBlockMutation = graphql(`
  mutation CreateBlock($title: String!) {
    createBlock(title: $title) {
      id
    }
  }
`)

const RenameBlockMutation = graphql(`
  mutation RenameBlock($blockId: ID!, $title: String!) {
    renameBlock(blockId: $blockId, title: $title)
  }
`)

const ArchiveBlockMutation = graphql(`
  mutation ArchiveBlock($blockId: ID!) {
    archiveBlock(blockId: $blockId)
  }
`)

const RestoreBlockMutation = graphql(`
  mutation RestoreBlock($blockId: ID!) {
    restoreBlock(blockId: $blockId)
  }
`)

export type BlockRow = { id: string; slug: string; title: string; state: string; isPublished: boolean; inUse: number }

type Draft = { id: string | null; title: string }

/**
 * The list of shared blocks, with the number of roadmaps that place each. Create, rename, archive and restore from here; the steps are edited in the block editor.
 */
export function BlocksAdmin({ blocks }: { blocks: BlockRow[] }) {
  const router = useRouter()
  const [create, creating] = useMutation(CreateBlockMutation)
  const [rename, renaming] = useMutation(RenameBlockMutation)
  const [archive] = useMutation(ArchiveBlockMutation)
  const [restore] = useMutation(RestoreBlockMutation)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)
  const active = blocks.filter((b) => b.state === 'active')
  const archived = blocks.filter((b) => b.state !== 'active')
  const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

  const submit = async () => {
    if (!draft) return
    setError(null)
    try {
      if (draft.id) {
        await rename({ variables: { blockId: draft.id, title: draft.title } })
        setDraft(null)
        router.refresh()
      } else {
        const result = await create({ variables: { title: draft.title } })
        const id = result.data?.createBlock.id
        setDraft(null)
        if (id) router.push(`/admin/blocks/${id}`)
      }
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
        <Button onClick={() => { setError(null); setDraft({ id: null, title: '' }) }}>New shared block</Button>
      </Flex>

      {pageError && <Text role="alert" color="fg.error" fontSize="sm">{pageError}</Text>}

      <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflow="hidden">
        <Table.Root size="lg">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader pl="6" fontWeight="medium" color="gray.700">Block</Table.ColumnHeader>
              <Table.ColumnHeader fontWeight="medium" color="gray.700">Status</Table.ColumnHeader>
              <Table.ColumnHeader fontWeight="medium" color="gray.700">Used in</Table.ColumnHeader>
              <Table.ColumnHeader />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {active.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={4} pl="6" color="gray.700">No shared blocks yet. Create one for steps that more than one roadmap needs.</Table.Cell>
              </Table.Row>
            )}
            {active.map((b) => (
              <Table.Row key={b.id}>
                <Table.Cell pl="6" fontWeight="semibold">{b.title}</Table.Cell>
                <Table.Cell>
                  <Text as="span" bg={b.isPublished ? 'black' : 'transparent'} color={b.isPublished ? 'white' : 'black'} borderWidth="1px" borderColor="black" borderRadius="sm" px="2" py="0.5" fontSize="sm">
                    {b.isPublished ? 'Published' : 'Draft only'}
                  </Text>
                </Table.Cell>
                <Table.Cell color="gray.700">{b.inUse === 0 ? 'No roadmaps' : `${b.inUse} roadmap${b.inUse === 1 ? '' : 's'}`}</Table.Cell>
                <Table.Cell textAlign="end" pr="6">
                  <Flex gap="2" justify="flex-end">
                    <Button asChild size="sm" variant="outline">
                      <NextLink href={`/admin/blocks/${b.id}`}>Edit</NextLink>
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setError(null); setDraft({ id: b.id, title: b.title }) }}>Rename</Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title={b.inUse > 0 ? 'Roadmaps still place this block, so it cannot be archived yet' : 'Stop offering this block'}
                      onClick={() => void run(() => archive({ variables: { blockId: b.id } }))}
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
            {archived.map((b) => (
              <Flex key={b.id} align="center" gap="3">
                <Text>{b.title}</Text>
                <Badge variant="outline">Archived</Badge>
                <Button size="xs" variant="outline" onClick={() => void run(() => restore({ variables: { blockId: b.id } }))}>Restore</Button>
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
                <Dialog.Title>{draft?.id ? 'Rename the shared block' : 'New shared block'}</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                {draft && (
                  <Stack gap="3">
                    <Field.Root required>
                      <Field.Label>Title</Field.Label>
                      <Input value={draft.title} placeholder="Graduate admission" onChange={(e) => setDraft({ ...draft, title: e.target.value })} borderColor="gray.400" />
                      <Field.HelperText fontSize="xs">
                        {draft.id ? 'The title labels the block in every roadmap that places it.' : 'You will add its steps in the editor next.'}
                      </Field.HelperText>
                    </Field.Root>
                    {error && <Text role="alert" color="fg.error" fontSize="sm">{error}</Text>}
                  </Stack>
                )}
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" type="button" onClick={() => setDraft(null)}>Cancel</Button>
                <Button type="submit" loading={creating.loading || renaming.loading} disabled={!draft?.title.trim()}>{draft?.id ? 'Save' : 'Create and open editor'}</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Stack>
  )
}

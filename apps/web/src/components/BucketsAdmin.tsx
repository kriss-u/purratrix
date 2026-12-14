'use client'

import { Badge, Box, Button, Dialog, Field, Flex, Input, Portal, Stack, Table, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'
import { ArchiveIcon, EditIcon, PlusIcon, RevertIcon } from './editor/icons'
import { matchesSearch, TableFilters } from './TableFilters'
import { SortHeader, useTableSort } from './TableSort'

const CreateBucketMutation = graphql(`
  mutation CreateBucket($title: String!) {
    createBucket(title: $title) {
      id
    }
  }
`)

const RenameBucketMutation = graphql(`
  mutation RenameBucket($bucketId: PublicID!, $title: String!) {
    renameBucket(bucketId: $bucketId, title: $title)
  }
`)

const ArchiveBucketMutation = graphql(`
  mutation ArchiveBucket($bucketId: PublicID!) {
    archiveBucket(bucketId: $bucketId)
  }
`)

const RestoreBucketMutation = graphql(`
  mutation RestoreBucket($bucketId: PublicID!) {
    restoreBucket(bucketId: $bucketId)
  }
`)

/** A bucket as the page lists it. */
export type BucketRow = {
  /** Its public id. */
  id: string
  /** The last part of its address in the admin. */
  slug: string
  /** Its title. */
  title: string
  /** `active` or `archived`. */
  state: string
  /** Whether a version is published. */
  isPublished: boolean
  /** How many items it offers. */
  items: number
  /** How many roadmaps link to it. */
  inUse: number
}

type Draft = { id: string | null; title: string }

/**
 * The list of buckets, with the number of items each offers and the number of roadmaps that link to it. Create, rename, archive and restore from here; the steps are edited in the bucket editor.
 */
export function BucketsAdmin({ buckets }: { buckets: BucketRow[] }) {
  const router = useRouter()
  const [create, creating] = useMutation(CreateBucketMutation)
  const [rename, renaming] = useMutation(RenameBucketMutation)
  const [archive] = useMutation(ArchiveBucketMutation)
  const [restore] = useMutation(RestoreBucketMutation)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [usage, setUsage] = useState('')
  const active = buckets.filter((b) => b.state === 'active')
  const shown = active.filter((b) => matchesSearch(search, b.title) && (!status || (status === 'published') === b.isPublished) && (!usage || (usage === 'used') === b.inUse > 0))
  const { sorted, sort, toggle } = useTableSort(shown, { title: (b) => b.title, status: (b) => (b.isPublished ? 'Published' : 'Draft only'), usage: (b) => b.inUse })
  const archived = buckets.filter((b) => b.state !== 'active')
  const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

  const submit = async () => {
    if (!draft) return
    setError(null)
    try {
      if (draft.id) {
        await rename({ variables: { bucketId: draft.id, title: draft.title } })
        setDraft(null)
        router.refresh()
      } else {
        const result = await create({ variables: { title: draft.title } })
        const id = result.data?.createBucket.id
        setDraft(null)
        if (id) router.push(`/admin/buckets/${id}`)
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
        <Button onClick={() => { setError(null); setDraft({ id: null, title: '' }) }}><PlusIcon />New bucket</Button>
      </Flex>

      {pageError && <Text role="alert" color="fg.error" fontSize="sm">{pageError}</Text>}

      <TableFilters
        search={search}
        onSearch={setSearch}
        placeholder="Search buckets"
        shown={shown.length}
        total={active.length}
        selects={[
          { label: 'Status', value: status, onChange: setStatus, options: [{ value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft only' }] },
          { label: 'Used in', value: usage, onChange: setUsage, options: [{ value: 'used', label: 'Has roadmaps' }, { value: 'unused', label: 'No roadmaps' }] },
        ]}
      />

      <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflowX="auto">
        <Table.Root size="lg" minW="max-content">
          <Table.Header>
            <Table.Row>
              <SortHeader pl="6" label="Bucket" sortKey="title" sort={sort} onSort={toggle} />
              <SortHeader label="Status" sortKey="status" sort={sort} onSort={toggle} />
              <SortHeader label="Used in" sortKey="usage" sort={sort} onSort={toggle} />
              <Table.ColumnHeader />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {shown.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={4} pl="6" color="gray.700">{active.length === 0 ? 'No buckets yet. Create one for steps, groups and notes that more than one roadmap needs.' : 'No buckets match these filters.'}</Table.Cell>
              </Table.Row>
            )}
            {sorted.map((b) => (
              <Table.Row key={b.id}>
                <Table.Cell pl="6" fontWeight="semibold">{b.title}</Table.Cell>
                <Table.Cell>
                  <Text as="span" bg={b.isPublished ? 'black' : 'transparent'} color={b.isPublished ? 'white' : 'black'} borderWidth="1px" borderColor="black" borderRadius="sm" px="2" py="0.5" fontSize="sm">
                    {b.isPublished ? 'Published' : 'Draft only'}
                  </Text>
                </Table.Cell>
                <Table.Cell color="gray.700">{b.inUse === 0 ? 'No roadmaps' : `${b.inUse} roadmap${b.inUse === 1 ? '' : 's'}`}</Table.Cell>
                <Table.Cell textAlign="start">
                  <Flex gap="2" justify="flex-start">
                    <Button asChild size="sm" variant="outline">
                      <NextLink href={`/admin/buckets/${b.id}`}><EditIcon />Edit</NextLink>
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setError(null); setDraft({ id: b.id, title: b.title }) }}><EditIcon />Rename</Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title={b.inUse > 0 ? 'Roadmaps still link to this bucket, so it cannot be archived yet' : 'Stop offering this bucket'}
                      onClick={() => void run(() => archive({ variables: { bucketId: b.id } }))}
                    >
                      <ArchiveIcon />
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
                <Button size="xs" variant="outline" onClick={() => void run(() => restore({ variables: { bucketId: b.id } }))}><RevertIcon />Restore</Button>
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
                <Dialog.Title>{draft?.id ? 'Rename the bucket' : 'New bucket'}</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                {draft && (
                  <Stack gap="3">
                    <Field.Root required>
                      <Field.Label>Title</Field.Label>
                      <Input value={draft.title} placeholder="Graduate admission" onChange={(e) => setDraft({ ...draft, title: e.target.value })} borderColor="gray.400" />
                      <Field.HelperText fontSize="xs">
                        {draft.id ? 'The title is only the name shown in the list.' : 'You will add its steps and mark the items in the editor next.'}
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

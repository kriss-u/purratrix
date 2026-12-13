'use client'

import { Badge, Box, Button, Checkbox, Dialog, Field, Flex, Input, Portal, Stack, Table, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'
import { ArchiveIcon, CloneIcon, EditIcon, OpenIcon, PlusIcon, RevertIcon } from './editor/icons'
import { matchesSearch, TableFilters } from './TableFilters'
import { SortHeader, useTableSort } from './TableSort'

const SaveProgramMutation = graphql(`
  mutation SaveProgram($id: PublicID, $name: String!, $abbreviation: String) {
    saveProgram(id: $id, name: $name, abbreviation: $abbreviation) {
      id
    }
  }
`)

const SetListingMutation = graphql(`
  mutation SetProgramListing($id: PublicID!, $college: String, $comingSoon: Boolean!, $levels: [String!]!) {
    setProgramListing(id: $id, college: $college, comingSoon: $comingSoon, levels: $levels) {
      id
    }
  }
`)

const CloneProgramMutation = graphql(`
  mutation CloneProgram($id: PublicID!, $name: String!) {
    cloneProgram(id: $id, name: $name) {
      id
    }
  }
`)

const ArchiveProgramMutation = graphql(`
  mutation ArchiveProgram($id: PublicID!) {
    archiveProgram(id: $id)
  }
`)

export type ProgramRow = { id: string; slug: string; name: string; abbreviation: string | null; college: string | null; comingSoon: boolean; state: string; inUse: number; publishedLevels: string[]; comingSoonLevels: string[] }
export type LevelOption = { key: string; name: string }

type Draft = { id: string | null; name: string; abbreviation: string; college: string; comingSoon: boolean; levels: string[]; published: string[]; cloneOf?: ProgramRow }

/** What the home page shows for a program, in words: a published roadmap makes it available, the switch announces it, otherwise it is hidden. */
function listing(p: ProgramRow): { label: string; color: string } {
  if (p.publishedLevels.length) return { label: 'Roadmap available', color: 'green' }
  if (p.comingSoon) return { label: 'Coming soon', color: 'orange' }
  return { label: 'Not shown', color: 'gray' }
}

/**
 * The list of programs, with the number of roadmaps in each. Add, rename, archive and restore from here.
 */
export function ProgramsAdmin({ programs, degreeLevels }: { programs: ProgramRow[]; degreeLevels: LevelOption[] }) {
  const router = useRouter()
  const [save, saving] = useMutation(SaveProgramMutation)
  const [clone, cloning] = useMutation(CloneProgramMutation)
  const [archive] = useMutation(ArchiveProgramMutation)
  const [setListing, listingState] = useMutation(SetListingMutation)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [usage, setUsage] = useState('')
  const active = programs.filter((p) => p.state === 'active')
  const shown = active.filter((p) => matchesSearch(search, p.name, p.abbreviation) && (!usage || (usage === 'used') === p.inUse > 0))
  const { sorted, sort, toggle } = useTableSort(shown, { name: (p) => p.name, abbreviation: (p) => p.abbreviation, college: (p) => p.college, roadmaps: (p) => p.inUse })
  const archived = programs.filter((p) => p.state !== 'active')
  const colleges = [...new Set(programs.map((p) => p.college).filter((c): c is string => !!c))].sort()
  const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

  const submit = async () => {
    if (!draft) return
    setError(null)
    try {
      if (draft.cloneOf) await clone({ variables: { id: draft.cloneOf.id, name: draft.name } })
      else {
        const saved = await save({ variables: { id: draft.id, name: draft.name, abbreviation: draft.abbreviation } })
        const id = saved.data?.saveProgram.id
        // Only levels without a published roadmap can be coming soon, so only those are sent.
        if (id) await setListing({ variables: { id, college: draft.college, comingSoon: draft.comingSoon, levels: draft.comingSoon ? draft.levels.filter((k) => !draft.published.includes(k)) : [] } })
      }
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
        <Button onClick={() => { setError(null); setDraft({ id: null, name: '', abbreviation: '', college: '', comingSoon: false, levels: [], published: [] }) }}><PlusIcon />Add a program</Button>
      </Flex>

      {pageError && <Text role="alert" color="fg.error" fontSize="sm">{pageError}</Text>}

      <TableFilters
        search={search}
        onSearch={setSearch}
        placeholder="Search name or abbreviation"
        shown={shown.length}
        total={active.length}
        selects={[{ label: 'Roadmaps', value: usage, onChange: setUsage, options: [{ value: 'used', label: 'Has roadmaps' }, { value: 'unused', label: 'No roadmaps yet' }] }]}
      />

      <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflowX="auto">
        <Table.Root size="lg" minW="max-content">
          <Table.Header>
            <Table.Row>
              <SortHeader pl="6" label="Program" sortKey="name" sort={sort} onSort={toggle} />
              <SortHeader label="Abbreviation" sortKey="abbreviation" sort={sort} onSort={toggle} />
              <SortHeader label="College" sortKey="college" sort={sort} onSort={toggle} />
              <SortHeader label="Roadmaps" sortKey="roadmaps" sort={sort} onSort={toggle} />
              <Table.ColumnHeader>On the home page</Table.ColumnHeader>
              <Table.ColumnHeader />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {shown.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={6} pl="6" color="gray.700">{active.length === 0 ? 'No programs yet. Add one to start a roadmap.' : 'No programs match these filters.'}</Table.Cell>
              </Table.Row>
            )}
            {sorted.map((p) => (
              <Table.Row key={p.id}>
                <Table.Cell pl="6" fontWeight="semibold">
                  <NextLink href={`/admin/programs/${p.id}`} title={`Open ${p.name}`} style={{ textDecoration: 'underline' }}>{p.name}</NextLink>
                </Table.Cell>
                <Table.Cell fontWeight="medium">{p.abbreviation ?? <Text as="span" color="gray.500" fontWeight="normal">Not set</Text>}</Table.Cell>
                <Table.Cell color="gray.700">{p.college ?? <Text as="span" color="gray.500">Not set</Text>}</Table.Cell>
                <Table.Cell color="gray.700">{p.inUse}</Table.Cell>
                <Table.Cell><Badge variant="subtle" colorPalette={listing(p).color}>{listing(p).label}</Badge></Table.Cell>
                <Table.Cell textAlign="start">
                  <Flex gap="2" justify="flex-start">
                    <Button asChild size="sm" variant="outline">
                      <NextLink href={`/admin/programs/${p.id}`}><OpenIcon />Open</NextLink>
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setError(null); setDraft({ id: p.id, name: p.name, abbreviation: p.abbreviation ?? '', college: p.college ?? '', comingSoon: p.comingSoon, levels: p.comingSoonLevels, published: p.publishedLevels }) }}><EditIcon />Edit</Button>
                    <Button size="sm" variant="ghost" title="Copy this program and all of its roadmaps under a new name" onClick={() => { setError(null); setDraft({ id: null, name: `${p.name} (copy)`, abbreviation: '', college: '', comingSoon: false, levels: [], published: [], cloneOf: p }) }}><CloneIcon />Clone</Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title={p.inUse > 0 ? 'Roadmaps still belong to this program, so it cannot be archived yet' : 'Stop offering this program'}
                      onClick={() => void run(() => archive({ variables: { id: p.id } }))}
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
            {archived.map((p) => (
              <Flex key={p.id} align="center" gap="3">
                <Text>{p.name}</Text>
                <Badge variant="outline">Archived</Badge>
                <Button size="xs" variant="outline" onClick={() => void run(() => save({ variables: { id: p.id, name: p.name, abbreviation: null } }))}><RevertIcon />Restore</Button>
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
                <Dialog.Title>{draft?.cloneOf ? `Clone ${draft.cloneOf.name}` : draft?.id ? 'Edit the program' : 'Add a program'}</Dialog.Title>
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
                    <Field.Root>
                      <Field.Label>Abbreviation</Field.Label>
                      <Input value={draft.abbreviation} maxLength={12} placeholder="CSE" onChange={(e) => setDraft({ ...draft, abbreviation: e.target.value })} borderColor="gray.400" />
                      <Field.HelperText fontSize="xs">{draft.cloneOf ? 'Optional. The copy needs its own, since each abbreviation belongs to one program.' : 'Optional. A short form such as CSE for Computer Science and Engineering, used in filters. Each program has its own.'}</Field.HelperText>
                    </Field.Root>
                    {!draft.cloneOf && (
                      <>
                        <Field.Root>
                          <Field.Label>College</Field.Label>
                          <Input value={draft.college} list="program-colleges" maxLength={60} placeholder="Engineering" onChange={(e) => setDraft({ ...draft, college: e.target.value })} borderColor="gray.400" />
                          <datalist id="program-colleges">{colleges.map((c) => <option key={c} value={c} />)}</datalist>
                          <Field.HelperText fontSize="xs">Optional. Programs are grouped by college on the home page.</Field.HelperText>
                        </Field.Root>
                        <Checkbox.Root checked={draft.comingSoon} onCheckedChange={(e) => setDraft({ ...draft, comingSoon: !!e.checked })}>
                          <Checkbox.HiddenInput />
                          <Checkbox.Control />
                          <Checkbox.Label>Show as coming soon on the home page</Checkbox.Label>
                        </Checkbox.Root>
                        <Text fontSize="xs" color="fg.muted" mt="-1">
                          Off keeps the program out of sight while you set it up. Once one of its roadmaps is published it shows as available whatever this says.
                        </Text>
                        {draft.comingSoon && (
                          // Not a Field: a checkbox takes its id from the Field around it, so several in one Field all become the same box and only the first can be ticked.
                          <Box role="group" aria-labelledby="coming-soon-levels-label">
                            <Text id="coming-soon-levels-label" fontSize="sm" fontWeight="medium" mb="1.5">Degree levels coming soon</Text>
                            <Stack gap="1.5">
                              {degreeLevels.map((l) => {
                                const live = draft.published.includes(l.key)
                                return (
                                  <Checkbox.Root key={l.key} disabled={live} checked={!live && draft.levels.includes(l.key)} onCheckedChange={(e) => setDraft((d) => (d ? { ...d, levels: e.checked ? [...new Set([...d.levels, l.key])] : d.levels.filter((k) => k !== l.key) } : d))}>
                                    <Checkbox.HiddenInput />
                                    <Checkbox.Control />
                                    <Checkbox.Label fontSize="sm">{l.name}{live ? ' (already published)' : ''}</Checkbox.Label>
                                  </Checkbox.Root>
                                )
                              })}
                            </Stack>
                            <Text fontSize="xs" color="fg.muted" mt="1.5">A level stops being coming soon by itself once its roadmap is published.</Text>
                          </Box>
                        )}
                      </>
                    )}
                    {error && <Text role="alert" color="fg.error" fontSize="sm">{error}</Text>}
                  </Stack>
                )}
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" type="button" onClick={() => setDraft(null)}>Cancel</Button>
                <Button type="submit" loading={saving.loading || cloning.loading || listingState.loading} disabled={!draft?.name.trim()}>Save</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Stack>
  )
}

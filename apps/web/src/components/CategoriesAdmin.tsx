'use client'

import { Badge, Box, Button, Checkbox, Dialog, Field, Flex, IconButton, Input, Menu, NativeSelect, Portal, Stack, Table, Text, Textarea } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'
import { ArchiveIcon, ChevronDownIcon, CloneIcon, EditIcon, OpenIcon, PlusIcon, RevertIcon } from './editor/icons'
import { matchesSearch, TableFilters } from './TableFilters'
import { treeLayout, TreeCellContent } from './CategoryTree'

const SaveCategoryMutation = graphql(`
  mutation SaveCategory($id: PublicID, $parentId: PublicID, $name: String!, $abbreviation: String, $description: String, $comingSoon: Boolean) {
    saveCategory(id: $id, parentId: $parentId, name: $name, abbreviation: $abbreviation, description: $description, comingSoon: $comingSoon) {
      id
    }
  }
`)

const SetCategoryScheduleMutation = graphql(`
  mutation SetCategorySchedule($id: PublicID!, $scheduleId: PublicID) {
    setCategorySchedule(id: $id, scheduleId: $scheduleId) {
      id
    }
  }
`)

const MoveCategoryMutation = graphql(`
  mutation MoveCategory($id: PublicID!, $parentId: PublicID) {
    moveCategory(id: $id, parentId: $parentId) {
      id
    }
  }
`)

const ReorderCategoriesMutation = graphql(`
  mutation ReorderCategories($ids: [PublicID!]!) {
    reorderCategories(ids: $ids)
  }
`)

const ArchiveCategoryMutation = graphql(`
  mutation SetCategoryArchived($id: PublicID!, $archived: Boolean!) {
    setCategoryArchived(id: $id, archived: $archived) {
      id
    }
  }
`)

const DeleteCategoryMutation = graphql(`
  mutation DeleteCategory($id: PublicID!) {
    deleteCategory(id: $id)
  }
`)

const CloneCategoryMutation = graphql(`
  mutation CloneCategory($id: PublicID!, $name: String!) {
    cloneCategory(id: $id, name: $name) {
      id
    }
  }
`)

/** A category as the page lists it. */
export type CategoryRow = {
  /** Its public id. */
  id: string
  /** The category above it; empty at the top. */
  parentId?: string | null
  /** Its name. */
  name: string
  /** A short form of the name. */
  abbreviation?: string | null
  /** What it is for, if anyone wrote it. */
  description?: string | null
  /** Whether the home page announces it while nothing is published in it. */
  comingSoon: boolean
  /** `active` or `archived`. */
  state: string
  /** How deep it is: 1 at the top. */
  depth: number
  /** The names from the top down, itself included. */
  path: string[]
  /** Roadmaps in it directly. */
  roadmaps: number
  /** Roadmaps in it and everything under it. */
  totalRoadmaps: number
  /** Published roadmaps in it and everything under it. */
  published: number
  /** Whether a category can go under it without the tree getting too deep. */
  canHaveChildren: boolean
  /** The schedule roadmaps in it follow, set here or passed down. */
  schedule?: CategorySchedule | null
  /** Whether this category sets that schedule itself. */
  ownSchedule?: boolean
}

/** The schedule a category's roadmaps follow. */
export type CategorySchedule = {
  /** The schedule's public id. */
  id: string
  /** Its name. */
  name: string
  /** Whether it comes from a category above. */
  inherited: boolean
  /** The category that set it, when inherited. */
  from?: string | null
}

/** What the open dialog is doing. */
type Draft =
  | { kind: 'add'; parent: CategoryRow | null; name: string; abbreviation: string; description: string; comingSoon: boolean; scheduleId: string }
  | { kind: 'edit'; row: CategoryRow; name: string; abbreviation: string; description: string; comingSoon: boolean; scheduleId: string }
  | { kind: 'move'; row: CategoryRow; parentId: string }
  | { kind: 'clone'; row: CategoryRow; name: string }
  | { kind: 'delete'; row: CategoryRow }

/** What the home page shows for a category, in words. */
function listing(c: CategoryRow): { label: string; color: string } {
  if (c.state !== 'active') return { label: 'Archived', color: 'gray' }
  if (c.published > 0) return { label: 'Roadmap available', color: 'green' }
  if (c.comingSoon) return { label: 'Coming soon', color: 'orange' }
  return { label: 'Not shown', color: 'gray' }
}

const TOP = ''

/** The schedule list's first choice: follow the category above, named with the schedule that gives. */
function inheritLabel(parent: CategoryRow | null): string {
  if (!parent) return 'None'
  return parent.schedule ? `Same as ${parent.name} (${parent.schedule.name})` : `Same as ${parent.name} (none)`
}
/** The value of the schedule list that follows the category above. */
const INHERIT = ''

/**
 * The category tree as an indented table, in the order readers see it. Each category can take sub-categories until the tree is four deep, be moved
 * (with everything under it) or reordered among its siblings, be copied with its roadmaps, and be archived or deleted once no roadmap is in it.
 */
export function CategoriesAdmin({ categories, schedules }: { categories: CategoryRow[]; schedules: { id: string; name: string }[] }) {
  const router = useRouter()
  const [save, saving] = useMutation(SaveCategoryMutation)
  const [setSchedule, settingSchedule] = useMutation(SetCategoryScheduleMutation)
  const [move, moving] = useMutation(MoveCategoryMutation)
  const [reorder, reordering] = useMutation(ReorderCategoriesMutation)
  const [archive] = useMutation(ArchiveCategoryMutation)
  const [remove, removing] = useMutation(DeleteCategoryMutation)
  const [clone, cloning] = useMutation(CloneCategoryMutation)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')
  const busy = saving.loading || settingSchedule.loading || moving.loading || removing.loading || cloning.loading

  // Categories whose sub-categories are folded away. While searching the tree is flattened to the matches, each with the path above it.
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const tree = treeLayout(categories)
  const shown = search ? categories.filter((c) => matchesSearch(search, c.name, c.abbreviation, c.description)) : categories.filter((c) => !tree.hidden(c, collapsed))
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const parents = categories.filter((c) => tree.hasChildren(c))
  const siblings = (c: CategoryRow) => categories.filter((s) => (s.parentId ?? null) === (c.parentId ?? null))
  const below = (c: CategoryRow) => new Set(categories.filter((d) => c.path.every((n, i) => d.path[i] === n)).map((d) => d.id))

  const run = async (action: () => Promise<unknown>) => {
    setPageError(null)
    try {
      await action()
      router.refresh()
    } catch (e) {
      setPageError(messageOf(e))
    }
  }

  const step = (c: CategoryRow, by: number) =>
    run(() => {
      const ids = siblings(c).map((s) => s.id)
      const i = ids.indexOf(c.id)
      ids.splice(i, 1)
      ids.splice(i + by, 0, c.id)
      return reorder({ variables: { ids } })
    })

  const submit = async () => {
    if (!draft) return
    setError(null)
    try {
      if (draft.kind === 'add') {
        const { data } = await save({ variables: { parentId: draft.parent?.id ?? null, name: draft.name, abbreviation: draft.abbreviation, description: draft.description, comingSoon: draft.comingSoon } })
        if (data && draft.scheduleId) await setSchedule({ variables: { id: data.saveCategory.id, scheduleId: draft.scheduleId } })
      } else if (draft.kind === 'edit') {
        await save({ variables: { id: draft.row.id, name: draft.name, abbreviation: draft.abbreviation, description: draft.description, comingSoon: draft.comingSoon } })
        const before = draft.row.ownSchedule ? draft.row.schedule?.id ?? INHERIT : INHERIT
        if (draft.scheduleId !== before) await setSchedule({ variables: { id: draft.row.id, scheduleId: draft.scheduleId || null } })
      }
      else if (draft.kind === 'move') await move({ variables: { id: draft.row.id, parentId: draft.parentId || null } })
      else if (draft.kind === 'clone') await clone({ variables: { id: draft.row.id, name: draft.name } })
      else await remove({ variables: { id: draft.row.id } })
      setDraft(null)
      router.refresh()
    } catch (e) {
      setError(messageOf(e))
    }
  }

  const open = (d: Draft) => {
    setError(null)
    setDraft(d)
  }

  return (
    <Stack gap="6">
      <Flex justify="flex-end">
        <Button onClick={() => open({ kind: 'add', parent: null, name: '', abbreviation: '', description: '', comingSoon: false, scheduleId: INHERIT })}><PlusIcon />Add a category</Button>
      </Flex>

      {pageError && <Text role="alert" color="fg.error" fontSize="sm">{pageError}</Text>}

      <TableFilters search={search} onSearch={setSearch} placeholder="Search categories" shown={shown.length} total={categories.length} />
      {!search && parents.length > 0 && (
        <Flex gap="2" mt="-3">
          <Button size="xs" variant="ghost" onClick={() => setCollapsed(new Set())} disabled={collapsed.size === 0}>Expand all</Button>
          <Button size="xs" variant="ghost" onClick={() => setCollapsed(new Set(parents.map((c) => c.id)))} disabled={collapsed.size === parents.length}>Collapse all</Button>
        </Flex>
      )}

      <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflowX="auto">
        <Table.Root size="lg" minW="max-content">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader pl="6">Category</Table.ColumnHeader>
              <Table.ColumnHeader>Abbreviation</Table.ColumnHeader>
              <Table.ColumnHeader>Schedule</Table.ColumnHeader>
              <Table.ColumnHeader>Roadmaps</Table.ColumnHeader>
              <Table.ColumnHeader>On the home page</Table.ColumnHeader>
              <Table.ColumnHeader />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {shown.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={6} pl="6" color="gray.700">{categories.length === 0 ? 'No categories yet. Add one to start a roadmap.' : 'No categories match.'}</Table.Cell>
              </Table.Row>
            )}
            {shown.map((c) => {
              const sibs = siblings(c)
              const index = sibs.findIndex((s) => s.id === c.id)
              const archived = c.state !== 'active'
              const parentArchived = !!c.parentId && categories.find((p) => p.id === c.parentId)?.state !== 'active'
              return (
                <Table.Row key={c.id} opacity={archived ? 0.6 : 1}>
                  <Table.Cell pl="4" py="0" fontWeight={c.depth === 1 && !search ? 'semibold' : 'medium'}>
                    <TreeCellContent
                      guides={search ? [] : tree.guides(c)}
                      expandable={!search && tree.hasChildren(c)}
                      expanded={!collapsed.has(c.id)}
                      onToggle={() => toggle(c.id)}
                      label={c.name}
                      trail={search ? c.path.slice(0, -1) : undefined}
                    >
                      <NextLink href={`/admin/categories/${c.id}`} title={`Open ${c.name}`} style={{ textDecoration: 'underline' }}>
                        {c.name}
                      </NextLink>
                    </TreeCellContent>
                  </Table.Cell>
                  <Table.Cell>{c.abbreviation ?? <Text as="span" color="gray.500">Not set</Text>}</Table.Cell>
                  <Table.Cell fontSize="sm">
                    {!c.schedule ? <Text as="span" color="gray.500">None</Text> : c.schedule.inherited ? <Text as="span" color="fg.muted" title={c.schedule.from ? `Set on ${c.schedule.from}` : undefined}>{c.schedule.name}</Text> : c.schedule.name}
                  </Table.Cell>
                  <Table.Cell color="gray.700" title={c.totalRoadmaps !== c.roadmaps ? `${c.roadmaps} here, the rest in categories under it` : undefined}>{c.totalRoadmaps}</Table.Cell>
                  <Table.Cell><Badge variant="subtle" colorPalette={listing(c).color}>{listing(c).label}</Badge></Table.Cell>
                  <Table.Cell>
                    <Flex gap="2" align="center">
                      <Button asChild size="sm" variant="outline">
                        <NextLink href={`/admin/categories/${c.id}`}><OpenIcon />Open</NextLink>
                      </Button>
                      {archived ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={parentArchived}
                          title={parentArchived ? 'Restore the category above it first' : 'Bring this category back, with everything under it'}
                          onClick={() => void run(() => archive({ variables: { id: c.id, archived: false } }))}
                        >
                          <RevertIcon />Restore
                        </Button>
                      ) : (
                        <>
                          {c.canHaveChildren && (
                            <Button size="sm" variant="ghost" title={`Add a category inside ${c.name}`} onClick={() => open({ kind: 'add', parent: c, name: '', abbreviation: '', description: '', comingSoon: false, scheduleId: INHERIT })}>
                              <PlusIcon />Add inside
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => open({ kind: 'edit', row: c, name: c.name, abbreviation: c.abbreviation ?? '', description: c.description ?? '', comingSoon: c.comingSoon, scheduleId: c.ownSchedule ? c.schedule?.id ?? INHERIT : INHERIT })}><EditIcon />Edit</Button>
                          {!search && (
                            <>
                              <IconButton size="xs" variant="ghost" aria-label={`Move ${c.name} up`} disabled={index <= 0 || reordering.loading} onClick={() => void step(c, -1)}>↑</IconButton>
                              <IconButton size="xs" variant="ghost" aria-label={`Move ${c.name} down`} disabled={index === sibs.length - 1 || reordering.loading} onClick={() => void step(c, 1)}>↓</IconButton>
                            </>
                          )}
                          <Menu.Root positioning={{ placement: 'bottom-end' }}>
                            <Menu.Trigger asChild>
                              <Button size="sm" variant="ghost" aria-label={`More for ${c.name}`}>More <ChevronDownIcon /></Button>
                            </Menu.Trigger>
                            <Portal>
                              <Menu.Positioner>
                                <Menu.Content>
                                  <Menu.Item value="move" onSelect={() => open({ kind: 'move', row: c, parentId: c.parentId ?? TOP })}>Move to…</Menu.Item>
                                  <Menu.Item value="clone" onSelect={() => open({ kind: 'clone', row: c, name: `${c.name} (copy)` })}><CloneIcon size={14} />Copy with its roadmaps</Menu.Item>
                                  <Menu.Item
                                    value="archive"
                                    disabled={c.totalRoadmaps > 0}
                                    title={c.totalRoadmaps > 0 ? 'Roadmaps are in it, so it cannot be archived yet' : undefined}
                                    onSelect={() => void run(() => archive({ variables: { id: c.id, archived: true } }))}
                                  >
                                    <ArchiveIcon size={14} />Archive
                                  </Menu.Item>
                                  <Menu.Item value="delete" color="fg.error" disabled={c.totalRoadmaps > 0} onSelect={() => open({ kind: 'delete', row: c })}>Delete…</Menu.Item>
                                </Menu.Content>
                              </Menu.Positioner>
                            </Portal>
                          </Menu.Root>
                        </>
                      )}
                    </Flex>
                  </Table.Cell>
                </Table.Row>
              )
            })}
          </Table.Body>
        </Table.Root>
      </Box>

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
                <Dialog.Title>
                  {draft?.kind === 'add' && (draft.parent ? `Add a category inside ${draft.parent.name}` : 'Add a category')}
                  {draft?.kind === 'edit' && `Edit ${draft.row.name}`}
                  {draft?.kind === 'move' && `Move ${draft.row.name}`}
                  {draft?.kind === 'clone' && `Copy ${draft.row.name}`}
                  {draft?.kind === 'delete' && `Delete ${draft.row.name}?`}
                </Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                {draft && (
                  <Stack gap="3">
                    {(draft.kind === 'add' || draft.kind === 'edit') && (
                      <>
                        <Field.Root required>
                          <Field.Label>Name</Field.Label>
                          <Input value={draft.name} maxLength={80} placeholder={draft.kind === 'add' && draft.parent ? "Master's" : 'Engineering'} onChange={(e) => setDraft({ ...draft, name: e.target.value })} borderColor="gray.400" />
                          {draft.kind === 'edit' && <Field.HelperText fontSize="xs">Roadmaps in it show the new name straight away. Their web addresses do not change.</Field.HelperText>}
                        </Field.Root>
                        <Field.Root>
                          <Field.Label>Abbreviation</Field.Label>
                          <Input value={draft.abbreviation} maxLength={12} placeholder="CSE" onChange={(e) => setDraft({ ...draft, abbreviation: e.target.value })} borderColor="gray.400" />
                          <Field.HelperText fontSize="xs">Optional. A short form, such as CSE for Computer Science and Engineering, shown on its home page card.</Field.HelperText>
                        </Field.Root>
                        <Field.Root>
                          <Field.Label>Description</Field.Label>
                          <Textarea value={draft.description} maxLength={500} rows={3} onChange={(e) => setDraft({ ...draft, description: e.target.value })} borderColor="gray.400" />
                          <Field.HelperText fontSize="xs">Optional. What belongs in this category. Editors and the assistant read it to tell what it is for.</Field.HelperText>
                        </Field.Root>
                        <Checkbox.Root checked={draft.comingSoon} onCheckedChange={(e) => setDraft({ ...draft, comingSoon: !!e.checked })}>
                          <Checkbox.HiddenInput />
                          <Checkbox.Control />
                          <Checkbox.Label>Show as coming soon on the home page</Checkbox.Label>
                        </Checkbox.Root>
                        <Text fontSize="xs" color="fg.muted" mt="-1">
                          Off keeps it out of sight while you set it up. Once a roadmap in it is published it shows as available whatever this says. A category
                          with nothing inside it shows as a line on the card of the one above.
                        </Text>
                        <Field.Root>
                          <Field.Label>Schedule</Field.Label>
                          <NativeSelect.Root>
                            <NativeSelect.Field value={draft.scheduleId} onChange={(e) => setDraft({ ...draft, scheduleId: e.target.value })} borderColor="gray.400">
                              <option value={INHERIT}>{inheritLabel(draft.kind === 'add' ? draft.parent : categories.find((p) => p.id === draft.row.parentId) ?? null)}</option>
                              {schedules.map((sc) => <option key={sc.id} value={sc.id}>{sc.name}</option>)}
                            </NativeSelect.Field>
                            <NativeSelect.Indicator />
                          </NativeSelect.Root>
                          <Field.HelperText fontSize="xs">Where its roadmaps&apos; default deadline dates come from. Categories inside it follow it unless they set their own.</Field.HelperText>
                        </Field.Root>
                      </>
                    )}
                    {draft.kind === 'move' && (
                      <Field.Root>
                        <Field.Label>Put it inside</Field.Label>
                        <NativeSelect.Root>
                          <NativeSelect.Field value={draft.parentId} onChange={(e) => setDraft({ ...draft, parentId: e.target.value })} borderColor="gray.400">
                            <option value={TOP}>The top of the tree</option>
                            {categories
                              .filter((p) => p.state === 'active' && p.canHaveChildren && !below(draft.row).has(p.id))
                              .map((p) => (
                                <option key={p.id} value={p.id}>{p.path.join(' › ')}</option>
                              ))}
                          </NativeSelect.Field>
                          <NativeSelect.Indicator />
                        </NativeSelect.Root>
                        <Field.HelperText fontSize="xs">Everything inside it moves too, and its roadmaps keep their web addresses. The tree goes at most four levels deep.</Field.HelperText>
                      </Field.Root>
                    )}
                    {draft.kind === 'clone' && (
                      <Field.Root required>
                        <Field.Label>Name of the copy</Field.Label>
                        <Input value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} borderColor="gray.400" />
                        <Field.HelperText fontSize="xs">
                          Copies the categories inside it and their {draft.row.totalRoadmaps} roadmap{draft.row.totalRoadmaps === 1 ? '' : 's'} as unpublished drafts, with the same schedules,
                          terms and deadline dates. The copy goes beside it and is not announced.
                        </Field.HelperText>
                      </Field.Root>
                    )}
                    {draft.kind === 'delete' && <Text fontSize="sm">It is removed with every category inside it. No roadmap is in any of them. This cannot be undone.</Text>}
                    {error && <Text role="alert" color="fg.error" fontSize="sm">{error}</Text>}
                  </Stack>
                )}
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" type="button" onClick={() => setDraft(null)}>Cancel</Button>
                <Button
                  type="submit"
                  loading={busy}
                  colorPalette={draft?.kind === 'delete' ? 'red' : undefined}
                  disabled={!!draft && 'name' in draft && !draft.name.trim()}
                >
                  {draft?.kind === 'delete' ? 'Delete' : draft?.kind === 'move' ? 'Move' : draft?.kind === 'clone' ? 'Copy' : 'Save'}
                </Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Stack>
  )
}

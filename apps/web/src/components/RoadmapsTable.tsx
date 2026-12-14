'use client'

import { Box, Button, Dialog, Flex, Portal, Stack, Table, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { termLabel, type TermT } from '@purratrix/graph-core'
import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { graphql } from '@/gql'
import { placeLabel, type CategoryOption } from '@/lib/categories'
import { ACCESS_NAMES, toAccess } from '@/lib/access'
import { CloneRoadmapDialog } from './CloneRoadmapDialog'
import { HealthBadge } from './HealthBadge'
import { EditIcon, ExternalIcon, RevertIcon } from './editor/icons'
import { SortHeader, useTableSort } from './TableSort'
import { matchesSearch, TableFilters } from './TableFilters'

const UnpublishMutation = graphql(`
  mutation UnpublishRoadmap($roadmapId: PublicID!) {
    unpublishRoadmap(roadmapId: $roadmapId)
  }
`)

export type RoadmapRow = {
  id: string
  slug: string
  title: string
  categoryId: string
  categoryPath: string[]
  degreeLevel: string | null
  term: unknown
  isPublished: boolean
  needsReview: boolean
  /** Who can open it: public, signedIn or cohorts. */
  access: string
}

/** A sort key that orders terms by year, then spring, summer, fall. */
function termYearKey(t: TermT): string {
  const { year, season } = t as { year?: number; season?: string }
  const order = { spring: 1, summer: 2, fall: 3 } as Record<string, number>
  return `${year ?? 0}-${order[season ?? ''] ?? 0}`
}

type Level = { key: string; name: string; abbreviation?: string | null; state: string }
/**
 * The roadmaps table, with filters for category (a category takes in everything under it), degree level, status and health. `within` is the path
 * of the category whose page this is: rows are then named from below it, since the page already says where they are.
 */
export function RoadmapsTable({ roadmaps, levels, categories, within, emptyText }: {
  roadmaps: RoadmapRow[]
  levels: Level[]
  categories: CategoryOption[]
  within?: string[]
  emptyText: string
}) {
  const router = useRouter()
  const [unpublish, unpublishing] = useMutation(UnpublishMutation)
  // The roadmap whose "Unpublish" is waiting for a yes, and what went wrong if it failed.
  const [confirm, setConfirm] = useState<RoadmapRow | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [level, setLevel] = useState('')
  const [status, setStatus] = useState('')
  const [health, setHealth] = useState('')
  const [access, setAccess] = useState('')

  // The roadmap's own category, with the categories above it (below this page's, if it is a category page) as a muted trail.
  const relative = (r: RoadmapRow) => r.categoryPath.slice(within?.length ?? 0)
  const nameOf = (r: RoadmapRow) => relative(r).at(-1) ?? r.title
  const trailOf = (r: RoadmapRow) => relative(r).slice(0, -1)
  const under = useMemo(() => categories.find((c) => c.id === categoryId)?.path, [categories, categoryId])
  const shown = useMemo(
    () =>
      roadmaps.filter(
        (r) =>
          (!under || under.every((name, i) => r.categoryPath[i] === name)) &&
          (!level || r.degreeLevel === level) &&
          (!status || (status === 'published') === r.isPublished) &&
          (!health || (health === 'review') === r.needsReview) &&
          (!access || r.access === access) &&
          matchesSearch(search, ...r.categoryPath, r.title, r.term ? termLabel(r.term as TermT) : ''),
      ),
    [roadmaps, under, level, status, health, access, search],
  )
  const { sorted, sort, toggle } = useTableSort(shown, {
    name: (r) => relative(r).join(' › ') || r.title,
    term: (r) => (r.term ? termYearKey(r.term as TermT) : null),
    status: (r) => (r.isPublished ? 'Published' : 'Draft'),
    health: (r) => (r.needsReview ? 1 : 0),
    access: (r) => ['public', 'signedIn', 'cohorts'].indexOf(r.access),
  })
  const activeLevels = levels.filter((l) => l.state === 'active')
  const abbr = (a?: string | null, name?: string) => (a ? `${a} · ${name}` : name ?? '')

  return (
    <Stack gap="4">
      <TableFilters
        search={search}
        onSearch={setSearch}
        placeholder="Search category, title or term"
        shown={shown.length}
        total={roadmaps.length}
        selects={[
          ...(categories.length > 1
            ? [{ label: 'Category', value: categoryId, onChange: setCategoryId, options: categories.filter((c) => !within || c.path.length > within.length).map((c) => ({ value: c.id, label: c.path.slice(within?.length ?? 0).join(' › ') })) }]
            : []),
          { label: 'Degree level', value: level, onChange: setLevel, options: levels.map((l) => ({ value: l.key, label: abbr(l.abbreviation, l.name) })) },
          { label: 'Status', value: status, onChange: setStatus, options: [{ value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft' }] },
          { label: 'Health', value: health, onChange: setHealth, options: [{ value: 'healthy', label: 'Healthy' }, { value: 'review', label: 'Needs review' }] },
          { label: 'Open to', value: access, onChange: setAccess, options: Object.entries(ACCESS_NAMES).map(([value, label]) => ({ value, label })) },
        ]}
      />
      <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflowX="auto">
        <Table.Root size="lg" minW="max-content">
          <Table.Header>
            <Table.Row>
              <SortHeader pl="6" label="Roadmap" sortKey="name" sort={sort} onSort={toggle} />
              <SortHeader label="Term" sortKey="term" sort={sort} onSort={toggle} />
              <SortHeader label="Status" sortKey="status" sort={sort} onSort={toggle} />
              <SortHeader label="Health" sortKey="health" sort={sort} onSort={toggle} />
              <SortHeader label="Open to" sortKey="access" sort={sort} onSort={toggle} />
              <Table.ColumnHeader />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {shown.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={6} pl="6" color="gray.700">{roadmaps.length === 0 ? emptyText : 'No roadmaps match these filters.'}</Table.Cell>
              </Table.Row>
            )}
            {sorted.map((r) => (
              <Table.Row key={r.id}>
                <Table.Cell pl="6">
                  {trailOf(r).length > 0 && <Text fontSize="xs" color="fg.muted" lineHeight="1.2">{trailOf(r).join(' › ')}</Text>}
                  <Text fontWeight="semibold">{nameOf(r)}</Text>
                </Table.Cell>
                <Table.Cell fontSize="sm" color="gray.700">{r.term ? termLabel(r.term as TermT) : 'Not set'}</Table.Cell>
                <Table.Cell>
                  <Text as="span" bg={r.isPublished ? 'black' : 'transparent'} color={r.isPublished ? 'white' : 'black'} borderWidth="1px" borderColor="black" borderRadius="sm" px="2" py="0.5" fontSize="sm">
                    {r.isPublished ? 'Published' : 'Draft'}
                  </Text>
                </Table.Cell>
                <Table.Cell><HealthBadge needsReview={r.needsReview} /></Table.Cell>
                <Table.Cell fontSize="sm" color="gray.700">{ACCESS_NAMES[toAccess(r.access, []).access]}</Table.Cell>
                <Table.Cell textAlign="start">
                  <Flex gap="3" justify="flex-start">
                    <Button asChild size="sm" variant="outline">
                      <NextLink href={`/admin/roadmaps/${r.id}`}><EditIcon />Edit</NextLink>
                    </Button>
                    <CloneRoadmapDialog source={r} levels={activeLevels} categories={categories} />
                    {r.isPublished && (
                      <Button asChild size="sm" variant="ghost">
                        <NextLink href={`/programs/${r.slug}`} target="_blank" rel="noopener"><ExternalIcon />View live</NextLink>
                      </Button>
                    )}
                    {r.isPublished && (
                      <Button size="sm" variant="ghost" title="Take this roadmap off the public site" onClick={() => { setFailure(null); setConfirm(r) }}>
                        <RevertIcon />Unpublish
                      </Button>
                    )}
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      </Box>

      <Dialog.Root open={confirm !== null} onOpenChange={(e) => !e.open && setConfirm(null)}>
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content>
              <Dialog.Header>
                <Dialog.Title>Unpublish {confirm ? placeLabel(confirm.categoryPath) : 'this roadmap'}?</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Stack gap="2" fontSize="sm">
                  <Text>The roadmap leaves the public site and the home page right away, and anyone with its link sees a page that does not exist.</Text>
                  <Text>Nothing is deleted. Your draft stays as it is, students keep their answers and progress, and publishing again brings it all back.</Text>
                  {failure && <Text role="alert" color="fg.error">{failure}</Text>}
                </Stack>
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" onClick={() => setConfirm(null)}>Cancel</Button>
                <Button
                  loading={unpublishing.loading}
                  onClick={async () => {
                    if (!confirm) return
                    setFailure(null)
                    try {
                      await unpublish({ variables: { roadmapId: confirm.id } })
                      setConfirm(null)
                      router.refresh()
                    } catch (e) {
                      setFailure(e instanceof Error ? e.message : 'Something went wrong. Try again.')
                    }
                  }}
                >
                  Unpublish
                </Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Stack>
  )
}

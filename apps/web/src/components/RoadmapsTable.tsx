'use client'

import { Box, Button, Flex, Stack, Table, Text } from '@chakra-ui/react'
import { termLabel, type TermT } from '@ecm/graph-core'
import NextLink from 'next/link'
import { useMemo, useState } from 'react'
import { CloneRoadmapDialog } from './CloneRoadmapDialog'
import { HealthBadge } from './HealthBadge'
import { EditIcon, ExternalIcon } from './editor/icons'
import { SortHeader, useTableSort } from './TableSort'
import { matchesSearch, TableFilters } from './TableFilters'

export type RoadmapRow = {
  id: string
  slug: string
  title: string
  programId: string
  program: string
  degreeLevel: string | null
  degree: string
  term: unknown
  isPublished: boolean
  needsReview: boolean
}

/** A sort key that orders terms by year, then spring, summer, fall. */
function termYearKey(t: TermT): string {
  const { year, season } = t as { year?: number; season?: string }
  const order = { spring: 1, summer: 2, fall: 3 } as Record<string, number>
  return `${year ?? 0}-${order[season ?? ''] ?? 0}`
}

type Level = { key: string; name: string; abbreviation?: string | null; state: string }
type Program = { id: string; name: string; abbreviation?: string | null; state: string }

/**
 * The roadmaps table, with filters for program, degree level, status and health. `showProgram` is off on a program's own page, where the program is already known.
 */
export function RoadmapsTable({ roadmaps, levels, programs, showProgram, emptyText }: {
  roadmaps: RoadmapRow[]
  levels: Level[]
  programs: Program[]
  showProgram: boolean
  emptyText: string
}) {
  const [search, setSearch] = useState('')
  const [programId, setProgramId] = useState('')
  const [level, setLevel] = useState('')
  const [status, setStatus] = useState('')
  const [health, setHealth] = useState('')

  const shown = useMemo(
    () =>
      roadmaps.filter(
        (r) =>
          (!programId || r.programId === programId) &&
          (!level || r.degreeLevel === level) &&
          (!status || (status === 'published') === r.isPublished) &&
          (!health || (health === 'review') === r.needsReview) &&
          matchesSearch(search, r.program, r.degree, r.title, r.term ? termLabel(r.term as TermT) : ''),
      ),
    [roadmaps, programId, level, status, health, search],
  )
  const { sorted, sort, toggle } = useTableSort(shown, {
    name: (r) => (showProgram ? `${r.program}, ${r.degree}` : r.degree),
    term: (r) => (r.term ? termYearKey(r.term as TermT) : null),
    status: (r) => (r.isPublished ? 'Published' : 'Draft'),
    health: (r) => (r.needsReview ? 1 : 0),
  })
  const activePrograms = programs.filter((p) => p.state === 'active')
  const activeLevels = levels.filter((l) => l.state === 'active')
  const abbr = (a?: string | null, name?: string) => (a ? `${a} · ${name}` : name ?? '')

  return (
    <Stack gap="4">
      <TableFilters
        search={search}
        onSearch={setSearch}
        placeholder={showProgram ? 'Search program, degree or term' : 'Search degree or term'}
        shown={shown.length}
        total={roadmaps.length}
        selects={[
          ...(showProgram
            ? [{ label: 'Program', value: programId, onChange: setProgramId, options: programs.map((p) => ({ value: p.id, label: abbr(p.abbreviation, p.name) })) }]
            : []),
          { label: 'Degree level', value: level, onChange: setLevel, options: levels.map((l) => ({ value: l.key, label: abbr(l.abbreviation, l.name) })) },
          { label: 'Status', value: status, onChange: setStatus, options: [{ value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft' }] },
          { label: 'Health', value: health, onChange: setHealth, options: [{ value: 'healthy', label: 'Healthy' }, { value: 'review', label: 'Needs review' }] },
        ]}
      />
      <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflow="hidden">
        <Table.Root size="lg">
          <Table.Header>
            <Table.Row>
              <SortHeader pl="6" label={showProgram ? 'Roadmap' : 'Degree'} sortKey="name" sort={sort} onSort={toggle} />
              <SortHeader label="Term" sortKey="term" sort={sort} onSort={toggle} />
              <SortHeader label="Status" sortKey="status" sort={sort} onSort={toggle} />
              <SortHeader label="Health" sortKey="health" sort={sort} onSort={toggle} />
              <Table.ColumnHeader />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {shown.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={5} pl="6" color="gray.700">{roadmaps.length === 0 ? emptyText : 'No roadmaps match these filters.'}</Table.Cell>
              </Table.Row>
            )}
            {sorted.map((r) => (
              <Table.Row key={r.id}>
                <Table.Cell pl="6" fontWeight="semibold">{showProgram ? `${r.program}, ${r.degree}` : r.degree}</Table.Cell>
                <Table.Cell fontSize="sm" color="gray.700">{r.term ? termLabel(r.term as TermT) : 'Not set'}</Table.Cell>
                <Table.Cell>
                  <Text as="span" bg={r.isPublished ? 'black' : 'transparent'} color={r.isPublished ? 'white' : 'black'} borderWidth="1px" borderColor="black" borderRadius="sm" px="2" py="0.5" fontSize="sm">
                    {r.isPublished ? 'Published' : 'Draft'}
                  </Text>
                </Table.Cell>
                <Table.Cell><HealthBadge needsReview={r.needsReview} /></Table.Cell>
                <Table.Cell textAlign="end" pr="6">
                  <Flex gap="3" justify="flex-end">
                    <Button asChild size="sm" variant="outline">
                      <NextLink href={`/admin/roadmaps/${r.id}`}><EditIcon />Edit</NextLink>
                    </Button>
                    <CloneRoadmapDialog source={r} levels={activeLevels} programs={activePrograms} />
                    {r.isPublished && (
                      <Button asChild size="sm" variant="ghost">
                        <NextLink href={`/programs/${r.slug}`} target="_blank" rel="noopener"><ExternalIcon />View live</NextLink>
                      </Button>
                    )}
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      </Box>
    </Stack>
  )
}

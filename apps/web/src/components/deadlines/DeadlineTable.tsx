import { Box, Button, Flex, Stack, Table, Text } from '@chakra-ui/react'
import { useState } from 'react'
import { ArchiveIcon, CopyToIcon, EditIcon } from '../editor/icons'
import { matchesSearch, TableFilters } from '../TableFilters'
import { SortHeader, useTableSort } from '../TableSort'
import { ruleDate, SEASONS } from '@purratrix/graph-core'
import { describeRule, niceDate, SEASON_NAMES } from './format'
import type { DeadlineTypeRow, LevelRow, SeasonRules } from './types'

type Props = {
  types: DeadlineTypeRow[]
  level: LevelRow | undefined
  yearOk: boolean
  yearNumber: number
  rulesOf: (t: DeadlineTypeRow) => SeasonRules
  canCopy: (t: DeadlineTypeRow) => boolean
  onEdit: (t: DeadlineTypeRow) => void
  onCopy: (t: DeadlineTypeRow) => void
  onArchive: (key: string) => void
}

/** One row per active deadline, with the date each season's rule gives for the chosen year. */
export function DeadlineTable({ types: allTypes, level, yearOk, yearNumber, rulesOf, canCopy, onEdit, onCopy, onArchive }: Props) {
  const [search, setSearch] = useState('')
  const [setup, setSetup] = useState('')
  const [usage, setUsage] = useState('')
  const shown = allTypes.filter(
    (t) =>
      matchesSearch(search, t.name) &&
      (!setup || (setup === 'set') === (Object.keys(rulesOf(t)).length > 0)) &&
      (!usage || (usage === 'used') === t.inUse > 0),
  )
  const { sorted, sort, toggle } = useTableSort(shown, {
    name: (t) => t.name,
    ...Object.fromEntries(
      SEASONS.map((s) => [
        s,
        (t: DeadlineTypeRow) => {
          const rule = rulesOf(t)[s]
          return rule && yearOk ? ruleDate(rule, { season: s, year: yearNumber }).toString() : null
        },
      ]),
    ),
  })
  return (
    <Stack gap="4">
    <TableFilters
      search={search}
      onSearch={setSearch}
      placeholder="Search deadlines"
      shown={shown.length}
      total={allTypes.length}
      selects={[
        { label: level?.name ?? 'This level', value: setup, onChange: setSetup, options: [{ value: 'set', label: 'Set up' }, { value: 'unset', label: 'Not set up' }] },
        { label: 'Used in', value: usage, onChange: setUsage, options: [{ value: 'used', label: 'Has roadmaps' }, { value: 'unused', label: 'Not used yet' }] },
      ]}
    />
    <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflowX="auto">
      <Table.Root size="lg" minW="max-content">
        <Table.Header>
          <Table.Row>
            <SortHeader pl="6" label="Deadline" sortKey="name" sort={sort} onSort={toggle} />
            {SEASONS.map((s) => (
              <SortHeader key={s} label={`${SEASON_NAMES[s]}${yearOk ? ` ${yearNumber}` : ''}`} sortKey={s} sort={sort} onSort={toggle} />
            ))}
            <Table.ColumnHeader />
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {shown.length === 0 && (
            <Table.Row>
              <Table.Cell colSpan={5} pl="6" color="gray.700">{!level ? 'Add a degree level first.' : allTypes.length === 0 ? 'No deadlines yet. Add one to get started.' : 'No deadlines match these filters.'}</Table.Cell>
            </Table.Row>
          )}
          {sorted.map((t) => (
            <Table.Row key={t.key}>
              <Table.Cell pl="6" verticalAlign="top">
                <Text fontWeight="semibold">{t.name}</Text>
                <Text fontSize="xs" color="gray.600">
                  {Object.keys(rulesOf(t)).length === 0 ? `Not set up for ${level?.name ?? 'this level'}` : t.inUse > 0 ? `Used in ${t.inUse} roadmap${t.inUse === 1 ? '' : 's'}` : 'Not used yet'}
                </Text>
              </Table.Cell>
              {SEASONS.map((s) => {
                const rule = rulesOf(t)[s]
                return (
                  <Table.Cell key={s} verticalAlign="top">
                    {rule ? (
                      <>
                        <Text fontWeight="medium">{yearOk ? niceDate(ruleDate(rule, { season: s, year: yearNumber })) : '—'}</Text>
                        <Text fontSize="xs" color="gray.600">{describeRule(rule)}</Text>
                      </>
                    ) : (
                      <Text color="gray.500">None</Text>
                    )}
                  </Table.Cell>
                )
              })}
              <Table.Cell textAlign="start" verticalAlign="top">
                <Flex gap="2" justify="flex-start">
                  <Button size="sm" variant="outline" onClick={() => onEdit(t)}><EditIcon />Edit</Button>
                  {Object.keys(rulesOf(t)).length > 0 && canCopy(t) && (
                    <Button size="sm" variant="ghost" title="Start another degree level with these rules" onClick={() => onCopy(t)}><CopyToIcon />Copy to level</Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => onArchive(t.key)} title={t.inUse > 0 ? 'Steps still use this deadline, so it cannot be archived yet' : 'Stop offering this deadline for every degree level'}><ArchiveIcon />Archive</Button>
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

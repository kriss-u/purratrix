'use client'

import { Badge, Box, Button, Dialog, Field, Flex, Heading, IconButton, Input, NativeSelect, Portal, Stack, Table, Text, Textarea } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { ruleDate, type DeadlineRuleT, type ScheduleRules } from '@purratrix/graph-core'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { describeRule, keyFrom, MONTHS, niceDate, YEAR_OFFSETS } from './schedules/format'
import {
  ArchiveDeadlineTypeMutation,
  CopyScheduleMutation,
  DeleteScheduleMutation,
  ReorderPeriodsMutation,
  SaveDeadlineTypeMutation,
  SavePeriodMutation,
  SaveScheduleMutation,
  SetPeriodArchivedMutation,
  SetScheduleRuleMutation,
} from './schedules/operations'

/** A period as the page lists it. */
export type PeriodRow = {
  /** Its key, fixed once made. */
  key: string
  /** Its name. */
  name: string
  /** What it is for, if anyone wrote it. */
  description?: string | null
  /** Its place in the list. */
  position: number
  /** `active` or `archived`. */
  state: string
  /** How many roadmaps use it. */
  inUse: number
}
/** A kind of deadline as the page lists it. */
export type DeadlineTypeRow = {
  /** Its key, fixed once made. */
  key: string
  /** Its name. */
  name: string
  /** What it is for, if anyone wrote it. */
  description?: string | null
  /** Its place in the list. */
  position: number
  /** `active` or `archived`. */
  state: string
  /** How many roadmaps use it. */
  inUse: number
}
/** A schedule as the page lists it. */
export type ScheduleRow = {
  /** Its public id. */
  id: string
  /** Its name. */
  name: string
  /** What it is for, if anyone wrote it. */
  description?: string | null
  /** When each kind of deadline falls in each period. */
  rules: ScheduleRules
  /** How many categories name it themselves. */
  categories: number
  /** How many roadmaps name it themselves. */
  roadmaps: number
}

/** The longest description the API takes. */
const DESCRIPTION_MAX = 500

/**
 * A name, a description (unless `description` is left out, as when copying) and, for something new, a key, being typed into the shared dialog, and
 * what saving them does.
 */
type NameDraft = {
  title: string
  name: string
  key?: string
  keyTyped?: boolean
  help?: string
  description?: string
  descriptionHelp?: string
  submit: (name: string, key: string, description: string) => Promise<unknown>
}
/** A rule being edited: which cell of the grid, and its current value (null for none). */
type RuleDraft = { type: DeadlineTypeRow; period: PeriodRow; rule: DeadlineRuleT }

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

/**
 * Schedules, periods and kinds of deadline. A schedule says when each kind of deadline falls in each period; categories pass a schedule down to the
 * roadmaps under them, and a roadmap's term (a period and a year) turns its schedule's rules into dates.
 */
export function SchedulesAdmin({ schedules, periods, types }: { schedules: ScheduleRow[]; periods: PeriodRow[]; types: DeadlineTypeRow[] }) {
  const router = useRouter()
  const [scheduleId, setScheduleId] = useState(schedules[0]?.id ?? '')
  const [year, setYear] = useState(String(new Date().getFullYear() + 1))
  const [nameDraft, setNameDraft] = useState<NameDraft | null>(null)
  const [ruleDraft, setRuleDraft] = useState<RuleDraft | null>(null)
  const [hasRule, setHasRule] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saveSchedule] = useMutation(SaveScheduleMutation)
  const [copySchedule] = useMutation(CopyScheduleMutation)
  const [deleteSchedule] = useMutation(DeleteScheduleMutation)
  const [setRule] = useMutation(SetScheduleRuleMutation)
  const [savePeriod] = useMutation(SavePeriodMutation)
  const [reorderPeriods] = useMutation(ReorderPeriodsMutation)
  const [archivePeriod] = useMutation(SetPeriodArchivedMutation)
  const [saveType] = useMutation(SaveDeadlineTypeMutation)
  const [archiveType] = useMutation(ArchiveDeadlineTypeMutation)

  const schedule = schedules.find((s) => s.id === scheduleId) ?? schedules[0]
  const activePeriods = periods.filter((p) => p.state === 'active')
  const activeTypes = types.filter((t) => t.state === 'active')
  const yearNumber = Number(year)
  const yearOk = Number.isInteger(yearNumber) && yearNumber >= 2000 && yearNumber <= 2200

  const run = async (action: () => Promise<unknown>) => {
    setPageError(null)
    try {
      await action()
      router.refresh()
    } catch (e) {
      setPageError(messageOf(e))
    }
  }
  const openName = (d: NameDraft) => {
    setError(null)
    setNameDraft(d)
  }
  const submitName = async () => {
    if (!nameDraft) return
    setError(null)
    setBusy(true)
    try {
      await nameDraft.submit(nameDraft.name, nameDraft.key ?? '', nameDraft.description ?? '')
      setNameDraft(null)
      router.refresh()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  const saveRule = async (rule: DeadlineRuleT | null) => {
    if (!ruleDraft || !schedule) return
    setError(null)
    setBusy(true)
    try {
      await setRule({ variables: { scheduleId: schedule.id, type: ruleDraft.type.key, period: ruleDraft.period.key, rule } })
      setRuleDraft(null)
      router.refresh()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  const movePeriod = (p: PeriodRow, by: number) =>
    run(() => {
      const keys = activePeriods.map((x) => x.key)
      const i = keys.indexOf(p.key)
      keys.splice(i, 1)
      keys.splice(i + by, 0, p.key)
      return reorderPeriods({ variables: { keys } })
    })

  const scheduleHelp = 'What the schedule is for and who follows it.'
  const periodHelp = 'When it runs and what it covers, such as “Intake that starts in late August”.'
  const typeHelp = 'What happens at this deadline, such as “Last day to submit a complete application”.'
  const newSchedule = () => openName({ title: 'New schedule', name: '', help: 'For example “Undergraduate admissions” or “Quarterly reviews”.', description: '', descriptionHelp: scheduleHelp, submit: async (name, _key, description) => {
    const { data } = await saveSchedule({ variables: { name, description } })
    if (data) setScheduleId(data.saveSchedule.id)
  } })

  return (
    <Stack gap="10">
      {pageError && <Text role="alert" color="fg.error" fontSize="sm">{pageError}</Text>}

      <Stack gap="4">
        <Heading as="h2" fontSize="xl">Schedules</Heading>
        {schedules.length === 0 ? (
          <Stack gap="3" align="flex-start">
            <Text color="gray.700">No schedules yet. {activePeriods.length === 0 || activeTypes.length === 0 ? 'Add periods and kinds of deadline below, then make a schedule.' : 'Make one to give roadmaps their dates.'}</Text>
            <Button onClick={newSchedule}>New schedule</Button>
          </Stack>
        ) : (
          <>
            <Flex gap="3" align="flex-end" wrap="wrap">
              <Field.Root w="auto" minW="260px">
                <Field.Label fontSize="sm" fontWeight="medium">Schedule</Field.Label>
                <NativeSelect.Root>
                  <NativeSelect.Field value={schedule?.id ?? ''} onChange={(e) => setScheduleId(e.target.value)}>
                    {schedules.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </NativeSelect.Field>
                  <NativeSelect.Indicator />
                </NativeSelect.Root>
              </Field.Root>
              <Button variant="outline" onClick={newSchedule}>New</Button>
              {schedule && (
                <>
                  <Button variant="outline" onClick={() => openName({ title: 'Edit schedule', name: schedule.name, description: schedule.description ?? '', descriptionHelp: scheduleHelp, submit: (name, _key, description) => saveSchedule({ variables: { id: schedule.id, name, description } }) })}>Edit</Button>
                  <Button variant="outline" onClick={() => openName({ title: `Copy ${schedule.name}`, name: `${schedule.name} (copy)`, help: 'The copy starts with the same rules.', submit: async (name) => {
                    const { data } = await copySchedule({ variables: { id: schedule.id, name } })
                    if (data) setScheduleId(data.copySchedule.id)
                  } })}>Copy</Button>
                  <Button variant="ghost" onClick={() => void run(async () => {
                    await deleteSchedule({ variables: { id: schedule.id } })
                    setScheduleId(schedules.find((s) => s.id !== schedule.id)?.id ?? '')
                  })}>Delete</Button>
                </>
              )}
              <Field.Root w="auto" ml="auto">
                <Field.Label fontSize="sm" fontWeight="medium">Show dates for</Field.Label>
                <Input w="110px" type="number" min={2000} max={2200} value={year} onChange={(e) => setYear(e.target.value)} />
              </Field.Root>
            </Flex>
            {schedule?.description && <Text fontSize="sm" whiteSpace="pre-line" maxW="720px">{schedule.description}</Text>}
            {schedule && (
              <Text fontSize="sm" color="gray.700">
                {schedule.categories + schedule.roadmaps === 0
                  ? 'Nothing uses this schedule yet. Choose it for a category under Categories, or for one roadmap in its Term dialog.'
                  : `Set on ${[schedule.categories && `${schedule.categories} categor${schedule.categories === 1 ? 'y' : 'ies'} (and what is under ${schedule.categories === 1 ? 'it' : 'them'})`, schedule.roadmaps && `${schedule.roadmaps} roadmap${schedule.roadmaps === 1 ? '' : 's'}`].filter(Boolean).join(' and ')}.`}
              </Text>
            )}
            {schedule && activePeriods.length > 0 && activeTypes.length > 0 && (
              <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflowX="auto">
                <Table.Root size="md" minW="max-content">
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeader pl="6">Deadline</Table.ColumnHeader>
                      {activePeriods.map((p) => <Table.ColumnHeader key={p.key}>{p.name}{yearOk ? ` ${yearNumber}` : ''}</Table.ColumnHeader>)}
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {activeTypes.map((t) => (
                      <Table.Row key={t.key}>
                        <Table.Cell pl="6" fontWeight="semibold">{t.name}</Table.Cell>
                        {activePeriods.map((p) => {
                          const rule = schedule.rules[t.key]?.[p.key]
                          return (
                            <Table.Cell key={p.key}>
                              <Button
                                size="sm"
                                variant={rule ? 'subtle' : 'ghost'}
                                h="auto"
                                py="1.5"
                                textAlign="start"
                                justifyContent="flex-start"
                                aria-label={`${t.name} in ${p.name}: ${rule ? describeRule(rule) : 'no date'}. Change`}
                                onClick={() => { setError(null); setHasRule(!!rule); setRuleDraft({ type: t, period: p, rule: rule ?? { month: 1, day: 15, yearOffset: 0 } }) }}
                              >
                                <Stack gap="0">
                                  <Text fontWeight="medium">{rule && yearOk ? niceDate(ruleDate(rule, { period: p.key, year: yearNumber })) : rule ? describeRule(rule) : 'No date'}</Text>
                                  {rule && yearOk && <Text fontSize="xs" color="fg.muted" fontWeight="normal">{describeRule(rule)}</Text>}
                                </Stack>
                              </Button>
                            </Table.Cell>
                          )
                        })}
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </Box>
            )}
            <Text fontSize="sm" color="gray.700" maxW="720px">
              Changing a rule does not move dates that roadmaps already have. It applies to terms set from now on, and to <b>Reset</b> in a roadmap&apos;s Term dialog.
            </Text>
          </>
        )}
      </Stack>

      <Flex gap="10" wrap="wrap" align="flex-start">
        <KeyedList
          title="Periods"
          what="period"
          help="The parts of a year a term can be in, in order: Fall, Spring, Summer, or Q1 to Q4."
          rows={periods}
          usage={(p) => (p.inUse ? `${p.inUse} roadmap${p.inUse === 1 ? '' : 's'}` : '')}
          onAdd={() => openName({ title: 'Add a period', name: '', key: '', description: '', descriptionHelp: periodHelp, submit: (name, key, description) => savePeriod({ variables: { key, name, description } }) })}
          onEdit={(p) => openName({ title: 'Edit period', name: p.name, description: p.description ?? '', descriptionHelp: periodHelp, submit: (name, _key, description) => savePeriod({ variables: { key: p.key, name, description } }) })}
          onArchive={(p, archived) => void run(() => archivePeriod({ variables: { key: p.key, archived } }))}
          onMove={(p, by) => void movePeriod(p, by)}
        />
        <KeyedList
          title="Kinds of deadline"
          what="kind of deadline"
          help="What a step's deadline can follow, such as a priority deadline. Each schedule says when it falls."
          rows={types}
          usage={(t) => (t.inUse ? `steps in ${t.inUse} roadmap${t.inUse === 1 ? '' : 's'}` : '')}
          onAdd={() => openName({ title: 'Add a kind of deadline', name: '', key: '', description: '', descriptionHelp: typeHelp, submit: (name, key, description) => saveType({ variables: { key, name, description } }) })}
          onEdit={(t) => openName({ title: 'Edit kind of deadline', name: t.name, description: t.description ?? '', descriptionHelp: typeHelp, submit: (name, _key, description) => saveType({ variables: { key: t.key, name, description } }) })}
          onArchive={(t, archived) => void run(() => archiveType({ variables: { key: t.key, archived } }))}
        />
      </Flex>

      <Dialog.Root open={nameDraft !== null} onOpenChange={(e) => !e.open && setNameDraft(null)}>
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content>
              <Dialog.Header><Dialog.Title>{nameDraft?.title}</Dialog.Title></Dialog.Header>
              <Dialog.Body>
                {nameDraft && (
                  <Stack gap="4">
                    <Field.Root>
                      <Field.Label>Name</Field.Label>
                      <Input
                        value={nameDraft.name}
                        autoFocus
                        onChange={(e) => setNameDraft({ ...nameDraft, name: e.target.value, ...(nameDraft.key !== undefined && !nameDraft.keyTyped ? { key: keyFrom(e.target.value) } : {}) })}
                      />
                      {nameDraft.help && <Field.HelperText>{nameDraft.help}</Field.HelperText>}
                    </Field.Root>
                    {nameDraft.key !== undefined && (
                      <Field.Root>
                        <Field.Label>Key</Field.Label>
                        <Input value={nameDraft.key} onChange={(e) => setNameDraft({ ...nameDraft, key: e.target.value, keyTyped: true })} fontFamily="mono" />
                        <Field.HelperText>Lower case letters, numbers and underscores. It cannot be changed later.</Field.HelperText>
                      </Field.Root>
                    )}
                    {nameDraft.description !== undefined && (
                      <Field.Root>
                        <Field.Label>Description <Text as="span" color="fg.muted" fontWeight="normal">(optional)</Text></Field.Label>
                        <Textarea value={nameDraft.description} maxLength={DESCRIPTION_MAX} rows={3} onChange={(e) => setNameDraft({ ...nameDraft, description: e.target.value })} />
                        <Field.HelperText>{nameDraft.descriptionHelp} Editors and the assistant read it to tell what this is for.</Field.HelperText>
                      </Field.Root>
                    )}
                    {error && <Text role="alert" fontSize="sm" color="fg.error">{error}</Text>}
                  </Stack>
                )}
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" onClick={() => setNameDraft(null)}>Cancel</Button>
                <Button loading={busy} disabled={!nameDraft?.name.trim()} onClick={() => void submitName()}>Save</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      <Dialog.Root open={ruleDraft !== null} onOpenChange={(e) => !e.open && setRuleDraft(null)}>
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content>
              <Dialog.Header><Dialog.Title>{ruleDraft ? `${ruleDraft.type.name}, ${ruleDraft.period.name}` : ''}</Dialog.Title></Dialog.Header>
              <Dialog.Body>
                {ruleDraft && (
                  <Stack gap="4">
                    <Text fontSize="sm" color="gray.700">When this deadline falls for a {ruleDraft.period.name} term under {schedule?.name}.</Text>
                    <Flex gap="3">
                      <Field.Root>
                        <Field.Label>Month</Field.Label>
                        <NativeSelect.Root>
                          <NativeSelect.Field value={ruleDraft.rule.month} onChange={(e) => setRuleDraft({ ...ruleDraft, rule: { ...ruleDraft.rule, month: Number(e.target.value) } })}>
                            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                          </NativeSelect.Field>
                          <NativeSelect.Indicator />
                        </NativeSelect.Root>
                      </Field.Root>
                      <Field.Root w="100px">
                        <Field.Label>Day</Field.Label>
                        <Input type="number" min={1} max={31} value={ruleDraft.rule.day} onChange={(e) => setRuleDraft({ ...ruleDraft, rule: { ...ruleDraft.rule, day: Number(e.target.value) } })} />
                      </Field.Root>
                    </Flex>
                    <Field.Root>
                      <Field.Label>Year</Field.Label>
                      <NativeSelect.Root>
                        <NativeSelect.Field value={ruleDraft.rule.yearOffset} onChange={(e) => setRuleDraft({ ...ruleDraft, rule: { ...ruleDraft.rule, yearOffset: Number(e.target.value) } })}>
                          {YEAR_OFFSETS.map(([o, label]) => <option key={o} value={o}>{label}</option>)}
                        </NativeSelect.Field>
                        <NativeSelect.Indicator />
                      </NativeSelect.Root>
                    </Field.Root>
                    {yearOk && ruleDraft.rule.day >= 1 && ruleDraft.rule.day <= 31 && (
                      <Text fontSize="sm">For {ruleDraft.period.name} {yearNumber}: <b>{niceDate(ruleDate(ruleDraft.rule, { period: ruleDraft.period.key, year: yearNumber }))}</b></Text>
                    )}
                    {error && <Text role="alert" fontSize="sm" color="fg.error">{error}</Text>}
                  </Stack>
                )}
              </Dialog.Body>
              <Dialog.Footer>
                {hasRule && <Button variant="ghost" mr="auto" disabled={busy} onClick={() => void saveRule(null)}>No date in this period</Button>}
                <Button variant="outline" onClick={() => setRuleDraft(null)}>Cancel</Button>
                <Button loading={busy} onClick={() => ruleDraft && void saveRule(ruleDraft.rule)}>Save</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Stack>
  )
}

/** A short list of keyed things (periods, kinds of deadline) with add, edit, archive and, for periods, ordering. */
function KeyedList<T extends { key: string; name: string; description?: string | null; state: string }>({ title, what, help, rows, usage, onAdd, onEdit, onArchive, onMove }: {
  title: string
  what: string
  help: string
  rows: T[]
  usage: (row: T) => string
  onAdd: () => void
  onEdit: (row: T) => void
  onArchive: (row: T, archived: boolean) => void
  onMove?: (row: T, by: number) => void
}) {
  const active = rows.filter((r) => r.state === 'active')
  return (
    <Stack gap="3" flex="1" minW="360px">
      <Flex justify="space-between" align="center">
        <Heading as="h2" fontSize="xl">{title}</Heading>
        <Button size="sm" variant="outline" onClick={onAdd}>Add a {what}</Button>
      </Flex>
      <Text fontSize="sm" color="gray.700">{help}</Text>
      <Stack gap="0" borderWidth="1px" borderColor="gray.100" borderRadius="lg">
        {rows.length === 0 && <Text px="4" py="3" fontSize="sm" color="gray.700">None yet.</Text>}
        {rows.map((r) => {
          const archived = r.state !== 'active'
          const i = active.findIndex((a) => a.key === r.key)
          return (
            <Flex key={r.key} px="4" py="2" gap="2" align="center" borderBottomWidth="1px" borderColor="gray.100" _last={{ borderBottomWidth: 0 }} opacity={archived ? 0.6 : 1}>
              <Box flex="1">
                <Text fontWeight="medium">{r.name} {archived && <Badge size="sm" variant="subtle">Archived</Badge>}</Text>
                {r.description && <Text fontSize="sm" color="gray.700" whiteSpace="pre-line">{r.description}</Text>}
                <Text fontSize="xs" color="fg.muted" fontFamily="mono">{r.key}{usage(r) ? ` · ${usage(r)}` : ''}</Text>
              </Box>
              {onMove && !archived && (
                <>
                  <IconButton size="xs" variant="ghost" aria-label={`Move ${r.name} up`} disabled={i <= 0} onClick={() => onMove(r, -1)}>↑</IconButton>
                  <IconButton size="xs" variant="ghost" aria-label={`Move ${r.name} down`} disabled={i === active.length - 1} onClick={() => onMove(r, 1)}>↓</IconButton>
                </>
              )}
              {!archived && <Button size="xs" variant="ghost" onClick={() => onEdit(r)}>Edit</Button>}
              <Button size="xs" variant="ghost" onClick={() => onArchive(r, !archived)}>{archived ? 'Restore' : 'Archive'}</Button>
            </Flex>
          )
        })}
      </Stack>
    </Stack>
  )
}

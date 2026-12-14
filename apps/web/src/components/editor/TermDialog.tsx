'use client'

import { Box, Button, Dialog, Field, Flex, Input, NativeSelect, Portal, Stack, Text } from '@chakra-ui/react'
import { useMutation, useQuery } from '@apollo/client/react'
import { defaultTermDates, termLabel, type Registry, type ScheduleRules, type TermT } from '@purratrix/graph-core'
import { useEffect, useState } from 'react'
import { graphql } from '@/gql'
import type { TermState } from './RegistryContext'

const SchedulesQuery = graphql(`
  query TermSchedules {
    schedules {
      id
      name
      rules
    }
  }
`)

const SetTermMutation = graphql(`
  mutation SetRoadmapTerm($roadmapId: PublicID!, $period: String!, $year: Int!, $scheduleId: PublicID) {
    setRoadmapTerm(roadmapId: $roadmapId, period: $period, year: $year, scheduleId: $scheduleId) {
      term
      termDates
      locked
      ownScheduleId
      schedule {
        id
        name
        inherited
        from
      }
    }
  }
`)

const SetTermDateMutation = graphql(`
  mutation SetTermDate($roadmapId: PublicID!, $type: String!, $date: String) {
    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {
      term
      termDates
      locked
      ownScheduleId
      schedule {
        id
        name
        inherited
        from
      }
    }
  }
`)

const SetLockedMutation = graphql(`
  mutation SetDeadlinesLocked($roadmapId: PublicID!, $locked: Boolean!) {
    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {
      term
      termDates
      locked
      ownScheduleId
      schedule {
        id
        name
        inherited
        from
      }
    }
  }
`)

/** The value of the schedule list that follows the category's schedule. */
const FOLLOW = ''

type TermResult = { term?: unknown; termDates?: unknown; locked: boolean; ownScheduleId?: string | null; schedule?: TermState['schedule'] }

/**
 * The Term dialog: the roadmap's term (a period and a year, such as Fall 2027), the schedule its default dates come from (its category's, or one
 * picked for this roadmap), and the date of each kind of deadline. Applying a term or schedule sets every date back to what the schedule gives; editing
 * one date changes just that one. Both update the published roadmap at once, since steps that follow the term show these dates.
 */
export function TermDialog({
  open,
  onClose,
  roadmapId,
  registry,
  state,
  onChange,
  isPublished,
}: {
  open: boolean
  onClose: () => void
  roadmapId: string
  registry: Registry
  state: TermState
  onChange: (state: TermState) => void
  isPublished: boolean
}) {
  const schedulesQuery = useQuery(SchedulesQuery, { skip: !open })
  const [setTerm, setTermStatus] = useMutation(SetTermMutation)
  const [setDate, setDateStatus] = useMutation(SetTermDateMutation)
  const [setLocked, setLockedStatus] = useMutation(SetLockedMutation)
  const periods = Object.values(registry.periods ?? {}).filter((p) => !p.archived || p.key === state.term?.period).sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  const [period, setPeriod] = useState(state.term?.period ?? periods[0]?.key ?? '')
  const [year, setYear] = useState(String(state.term?.year ?? new Date().getFullYear() + 1))
  const [scheduleId, setScheduleId] = useState(state.ownScheduleId ?? FOLLOW)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setPeriod(state.term?.period ?? periods[0]?.key ?? '')
    setYear(String(state.term?.year ?? new Date().getFullYear() + 1))
    setScheduleId(state.ownScheduleId ?? FOLLOW)
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open])

  const schedules = schedulesQuery.data?.schedules ?? []
  const rules = (schedules.find((s) => s.id === state.schedule?.id)?.rules ?? {}) as ScheduleRules
  // The kinds of deadline worth listing: those with a date for this roadmap, or with a rule in its schedule.
  const types = Object.values(registry.deadlineTypes ?? {})
    .filter((t) => state.termDates[t.key] || (!t.archived && rules[t.key]))
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  const yearNumber = Number(year)
  const yearOk = Number.isInteger(yearNumber) && yearNumber >= 2000 && yearNumber <= 2200
  const changed = !state.term || state.term.period !== period || state.term.year !== yearNumber || (state.ownScheduleId ?? FOLLOW) !== scheduleId
  const busy = setTermStatus.loading || setDateStatus.loading || setLockedStatus.loading
  const locked = state.locked
  const inheritedName = state.schedule?.inherited ? state.schedule.name : null
  const followLabel = state.ownScheduleId ? 'Follow the category' : inheritedName ? `Follow the category (${inheritedName}${state.schedule?.from ? `, from ${state.schedule.from}` : ''})` : 'Follow the category (it has no schedule)'

  const apply = (data: TermResult | undefined | null) => {
    if (!data) return
    onChange({
      term: (data.term as TermT | null) ?? null,
      termDates: (data.termDates as Record<string, string>) ?? {},
      locked: data.locked,
      ownScheduleId: data.ownScheduleId ?? null,
      schedule: data.schedule ?? null,
    })
  }
  const fail = () => setError(locked ? 'These deadlines are locked. Unlock them to make a change.' : 'Could not save the change. Try again.')

  return (
    <Dialog.Root open={open} onOpenChange={(e) => !e.open && onClose()}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Term and deadlines</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="5">
                <Flex align="center" justify="space-between" gap="3" borderWidth="1px" borderColor="gray.200" borderRadius="md" p="3">
                  <Text fontSize="sm">
                    {locked
                      ? 'Locked. The term, schedule and dates cannot be changed until you unlock them.'
                      : isPublished ? 'Unlocked. Changes update the published roadmap at once.' : 'Publishing locks the term, schedule and dates.'}
                  </Text>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={setLockedStatus.loading}
                    disabled={busy}
                    onClick={async () => {
                      setError(null)
                      const result = await setLocked({ variables: { roadmapId, locked: !locked } }).catch(() => null)
                      if (result?.data) apply(result.data.setDeadlinesLocked)
                      else setError('Could not change the lock. Try again.')
                    }}
                  >
                    {locked ? 'Unlock' : 'Lock'}
                  </Button>
                </Flex>
                {periods.length === 0 ? (
                  <Text fontSize="sm" color="fg.muted">There are no periods yet. Add them (Fall, Q1...) under Admin, Schedules, to give this roadmap a term.</Text>
                ) : (
                  <>
                    <Box>
                      <Text fontSize="sm" fontWeight="medium" mb="2">Schedule</Text>
                      <NativeSelect.Root disabled={locked}>
                        <NativeSelect.Field value={scheduleId} onChange={(e) => setScheduleId(e.target.value)} aria-label="Schedule">
                          <option value={FOLLOW}>{followLabel}</option>
                          {schedules.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </NativeSelect.Field>
                        <NativeSelect.Indicator />
                      </NativeSelect.Root>
                      <Text fontSize="xs" color="fg.muted" mt="2">The default deadline dates come from this schedule. Most roadmaps follow their category&apos;s.</Text>
                    </Box>
                    <Box>
                      <Text fontSize="sm" fontWeight="medium" mb="2">Term</Text>
                      <Flex gap="2" align="flex-end">
                        <NativeSelect.Root w="160px" disabled={locked}>
                          <NativeSelect.Field value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Period">
                            {periods.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
                          </NativeSelect.Field>
                          <NativeSelect.Indicator />
                        </NativeSelect.Root>
                        <Input w="100px" type="number" disabled={locked} value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year" />
                        <Button
                          disabled={locked || !yearOk || !period || !changed || busy}
                          loading={setTermStatus.loading}
                          onClick={async () => {
                            setError(null)
                            try {
                              const result = await setTerm({ variables: { roadmapId, period, year: yearNumber, scheduleId: scheduleId || null } })
                              if (result.data) apply(result.data.setRoadmapTerm)
                              else fail()
                            } catch (e) {
                              setError(e instanceof Error ? e.message : 'Could not save the change. Try again.')
                            }
                          }}
                        >
                          {state.term ? 'Apply' : 'Set term'}
                        </Button>
                      </Flex>
                      <Text fontSize="xs" color="fg.muted" mt="2">
                        {state.term
                          ? `Applying a new term or schedule sets every date below back to what the schedule gives.${isPublished ? ' The published roadmap updates at once.' : ''}`
                          : 'Pick a term to fill in the dates from the schedule.'}
                      </Text>
                    </Box>
                  </>
                )}
                <Box>
                  <Text fontSize="sm" fontWeight="medium" mb="2">{state.term ? `Dates for ${termLabel(state.term, registry.periods)}` : 'Dates'}</Text>
                  <Stack gap="3">
                    {types.length === 0 && (
                      <Text fontSize="sm" color="fg.muted">
                        {state.schedule ? `${state.schedule.name} has no deadlines for this period yet. Add them under Admin, Schedules.` : 'No schedule applies yet. Choose one above, or set one for the category under Admin, Categories.'}
                      </Text>
                    )}
                    {types.map((t) => {
                      const date = state.termDates[t.key] ?? ''
                      const fallback = state.term ? defaultTermDates(state.term, rules)[t.key] : undefined
                      const edited = !!date && date !== fallback
                      return (
                        <Field.Root key={t.key}>
                          <Field.Label fontSize="sm">{t.name}</Field.Label>
                          <Flex gap="2" w="full">
                            <Input
                              type="date"
                              key={`${t.key}:${date}`}
                              defaultValue={date}
                              disabled={!state.term || locked}
                              onBlur={async (e) => {
                                const next = e.target.value
                                if (!next || next === date) return
                                setError(null)
                                const result = await setDate({ variables: { roadmapId, type: t.key, date: next } }).catch(() => null)
                                if (result?.data) apply(result.data.setTermDate)
                                else fail()
                              }}
                            />
                            <Button
                              variant="ghost"
                              disabled={locked || !edited || busy}
                              title="Go back to the schedule's date"
                              onClick={async () => {
                                setError(null)
                                const result = await setDate({ variables: { roadmapId, type: t.key, date: null } }).catch(() => null)
                                if (result?.data) apply(result.data.setTermDate)
                                else fail()
                              }}
                            >
                              Reset
                            </Button>
                          </Flex>
                          <Field.HelperText fontSize="xs">
                            {!state.term ? 'Set a term first.' : !date ? 'The schedule has no date for this period. Pick one.' : edited ? (fallback ? 'Changed from the schedule.' : 'Set for this roadmap only.') : "The schedule's date for this term."}
                          </Field.HelperText>
                        </Field.Root>
                      )
                    })}
                  </Stack>
                </Box>
                {error && <Text fontSize="sm" color="fg.error">{error}</Text>}
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button onClick={onClose}>Done</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

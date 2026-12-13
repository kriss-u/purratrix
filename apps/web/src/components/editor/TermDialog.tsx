'use client'

import { Box, Button, Dialog, Field, Flex, Input, NativeSelect, Portal, Stack, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { defaultTermDates, SEASONS, termLabel, type Registry, type SeasonT, type TermT } from '@purratrix/graph-core'
import { useEffect, useState } from 'react'
import { graphql } from '@/gql'
import type { TermState } from './RegistryContext'

const SetTermMutation = graphql(`
  mutation SetRoadmapTerm($roadmapId: PublicID!, $season: String!, $year: Int!, $degreeLevel: String!) {
    setRoadmapTerm(roadmapId: $roadmapId, season: $season, year: $year, degreeLevel: $degreeLevel) {
      degreeLevel
      term
      termDates
      locked
    }
  }
`)

const SetTermDateMutation = graphql(`
  mutation SetTermDate($roadmapId: PublicID!, $type: String!, $date: String) {
    setTermDate(roadmapId: $roadmapId, type: $type, date: $date) {
      degreeLevel
      term
      termDates
      locked
    }
  }
`)

const SetLockedMutation = graphql(`
  mutation SetDeadlinesLocked($roadmapId: PublicID!, $locked: Boolean!) {
    setDeadlinesLocked(roadmapId: $roadmapId, locked: $locked) {
      degreeLevel
      term
      termDates
      locked
    }
  }
`)

const SEASON_NAMES: Record<SeasonT, string> = { fall: 'Fall', spring: 'Spring', summer: 'Summer' }

/**
 * The Term dialog: the roadmap's degree level and term (Fall 2027) and the date of each kind of deadline for it.
 * Changing the level or term sets every date back to the defaults for the new level and term. Editing one date changes just that one.
 * Both update the published roadmap straight away, since steps that follow the term show these dates.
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
  const [setTerm, setTermStatus] = useMutation(SetTermMutation)
  const [setDate, setDateStatus] = useMutation(SetTermDateMutation)
  const [setLocked, setLockedStatus] = useMutation(SetLockedMutation)
  const [season, setSeason] = useState<SeasonT>(state.term?.season ?? 'fall')
  const [year, setYear] = useState(String(state.term?.year ?? new Date().getFullYear() + 1))
  const [level, setLevel] = useState(state.degreeLevel ?? '')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setSeason(state.term?.season ?? 'fall')
    setYear(String(state.term?.year ?? new Date().getFullYear() + 1))
    setLevel(state.degreeLevel ?? '')
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open])

  const levels = Object.values(registry.degreeLevels ?? {})
  // Only the kinds of deadline that the roadmap's degree level has rules for are listed.
  const types = Object.values(registry.deadlineTypes ?? {}).filter((t) => state.degreeLevel && Object.keys(t.rules[state.degreeLevel] ?? {}).length > 0)
  const yearNumber = Number(year)
  const yearOk = Number.isInteger(yearNumber) && yearNumber >= 2000 && yearNumber <= 2200
  const termChanged = !state.term || state.term.season !== season || state.term.year !== yearNumber || state.degreeLevel !== level
  const busy = setTermStatus.loading || setDateStatus.loading || setLockedStatus.loading
  const locked = state.locked

  const apply = (data: { term?: unknown; degreeLevel?: unknown; termDates?: unknown; locked?: boolean } | undefined | null) => {
    if (!data) return
    onChange({ term: (data.term as TermT | null) ?? null, degreeLevel: (data.degreeLevel as string | null) ?? null, termDates: (data.termDates as Record<string, string>) ?? {}, locked: (data as { locked?: boolean }).locked ?? state.locked })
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
                      ? 'Locked. The level, term and dates cannot be changed until you unlock them.'
                      : isPublished ? 'Unlocked. Changes update the published roadmap at once.' : 'Publishing locks the level, term and dates.'}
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
                <Box>
                  <Text fontSize="sm" fontWeight="medium" mb="2">Degree level</Text>
                  <NativeSelect.Root disabled={locked}>
                    <NativeSelect.Field value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Degree level">
                      {!level && <option value="">Choose a degree level</option>}
                      {levels.map((l) => (
                        <option key={l.key} value={l.key}>{l.name}</option>
                      ))}
                    </NativeSelect.Field>
                    <NativeSelect.Indicator />
                  </NativeSelect.Root>
                  <Text fontSize="xs" color="fg.muted" mt="2">The default deadline dates depend on the degree level.</Text>
                </Box>
                <Box>
                  <Text fontSize="sm" fontWeight="medium" mb="2">Term</Text>
                  <Flex gap="2" align="flex-end">
                    <NativeSelect.Root w="140px" disabled={locked}>
                      <NativeSelect.Field value={season} onChange={(e) => setSeason(e.target.value as SeasonT)} aria-label="Season">
                        {SEASONS.map((s) => (
                          <option key={s} value={s}>{SEASON_NAMES[s]}</option>
                        ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                    <Input w="100px" type="number" disabled={locked} value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year" />
                    <Button
                      disabled={locked || !yearOk || !level || !termChanged || busy}
                      loading={setTermStatus.loading}
                      onClick={async () => {
                        setError(null)
                        const result = await setTerm({ variables: { roadmapId, season, year: yearNumber, degreeLevel: level } }).catch(() => null)
                        if (result?.data) apply(result.data.setRoadmapTerm)
                        else fail()
                      }}
                    >
                      {state.term ? 'Apply' : 'Set term'}
                    </Button>
                  </Flex>
                  <Text fontSize="xs" color="fg.muted" mt="2">
                    {state.term
                      ? `Applying a new level or term sets every date below back to the defaults for it.${isPublished ? ' The published roadmap updates at once.' : ''}`
                      : 'Pick a term to fill in the dates from the defaults.'}
                  </Text>
                </Box>
                <Box>
                  <Text fontSize="sm" fontWeight="medium" mb="2">{state.term ? `Dates for ${termLabel(state.term)}` : 'Dates'}</Text>
                  <Stack gap="3">
                    {types.length === 0 && <Text fontSize="sm" color="fg.muted">{state.degreeLevel ? 'No deadlines are set up for this degree level yet. Add them under Admin, Deadlines.' : 'Choose a degree level to see its deadlines.'}</Text>}
                    {types.map((t) => {
                      const date = state.termDates[t.key] ?? ''
                      const fallback = state.term ? defaultTermDates(state.term, state.degreeLevel, [t])[t.key] : undefined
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
                              title="Go back to the default date"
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
                            {!state.term ? 'Set a term first.' : !date ? `No default for ${SEASON_NAMES[state.term.season]}. Pick a date.` : edited ? 'Changed from the default.' : 'Default for this term.'}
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

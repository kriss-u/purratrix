'use client'

import { Badge, Box, Button, Checkbox, Dialog, Field, Flex, Input, NativeSelect, Portal, Stack, Table, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { ruleDate, SEASONS, type DeadlineRuleT, type SeasonT } from '@ecm/graph-core'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'

const SaveDegreeLevelMutation = graphql(`
  mutation SaveDegreeLevel($key: String!, $name: String!) {
    saveDegreeLevel(key: $key, name: $name) {
      key
    }
  }
`)

const ArchiveDegreeLevelMutation = graphql(`
  mutation ArchiveDegreeLevel($key: String!) {
    archiveDegreeLevel(key: $key) {
      key
    }
  }
`)

const SaveDeadlineTypeMutation = graphql(`
  mutation SaveDeadlineType($key: String!, $name: String!, $level: String!, $rules: JSON!) {
    saveDeadlineType(key: $key, name: $name, level: $level, rules: $rules) {
      key
    }
  }
`)

const CopyDeadlineRulesMutation = graphql(`
  mutation CopyDeadlineRules($key: String!, $fromLevel: String!, $toLevel: String!) {
    copyDeadlineRules(key: $key, fromLevel: $fromLevel, toLevel: $toLevel) {
      key
    }
  }
`)

const ArchiveDeadlineTypeMutation = graphql(`
  mutation ArchiveDeadlineType($key: String!) {
    archiveDeadlineType(key: $key) {
      key
    }
  }
`)

export type SeasonRules = Partial<Record<SeasonT, DeadlineRuleT>>
export type DeadlineTypeRow = { key: string; name: string; rules: Record<string, SeasonRules>; state: string; inUse: number }
export type LevelRow = { key: string; name: string; state: string; inUse: number }

const SEASON_NAMES: Record<SeasonT, string> = { fall: 'Fall', spring: 'Spring', summer: 'Summer' }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const YEAR_OFFSETS: [number, string][] = [
  [-2, '2 years before the term'],
  [-1, 'the year before the term'],
  [0, 'the same year as the term'],
  [1, 'the year after the term'],
]

/** Formats an ISO date as, for example, Dec 1, 2026. */
function niceDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y!, m! - 1, d!).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Describes a rule in words, for example "Dec 1, the year before the term". */
function describeRule(rule: DeadlineRuleT): string {
  return `${MONTHS[rule.month - 1]!.slice(0, 3)} ${rule.day}, ${YEAR_OFFSETS.find(([o]) => o === rule.yearOffset)?.[1] ?? ''}`
}

/** Turns a name into a key: "Priority deadline" becomes priority_deadline. */
function keyFrom(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^[^a-z]+/, '').slice(0, 32)
}

type Draft = { key: string; name: string; isNew: boolean; rules: SeasonRules }
type LevelDraft = { key: string; name: string; isNew: boolean }

/**
 * The deadline kinds for one degree level at a time, one row each, with the date each season's rule gives for a chosen year.
 * Add, change and archive deadlines from here, and manage the list of degree levels.
 */
export function DeadlinesAdmin({ types, levels }: { types: DeadlineTypeRow[]; levels: LevelRow[] }) {
  const router = useRouter()
  const [save, saving] = useMutation(SaveDeadlineTypeMutation)
  const [copyRules, copying] = useMutation(CopyDeadlineRulesMutation)
  const [copyDraft, setCopyDraft] = useState<{ type: DeadlineTypeRow; toLevel: string } | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [archive] = useMutation(ArchiveDeadlineTypeMutation)
  const [saveLevel, savingLevel] = useMutation(SaveDegreeLevelMutation)
  const [archiveLevel] = useMutation(ArchiveDegreeLevelMutation)
  const activeLevels = levels.filter((l) => l.state === 'active')
  const [levelKey, setLevelKey] = useState(activeLevels[0]?.key ?? '')
  const level = activeLevels.find((l) => l.key === levelKey) ?? activeLevels[0]
  const [levelDraft, setLevelDraft] = useState<LevelDraft | null>(null)
  const [levelError, setLevelError] = useState<string | null>(null)
  const [year, setYear] = useState(String(new Date().getMonth() >= 8 ? new Date().getFullYear() + 1 : new Date().getFullYear()))
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)

  const yearNumber = Number(year)
  const yearOk = Number.isInteger(yearNumber) && yearNumber >= 2000 && yearNumber <= 2200
  const active = types.filter((t) => t.state === 'active')
  const archived = types.filter((t) => t.state !== 'active')
  const rulesOf = (t: DeadlineTypeRow): SeasonRules => (level ? t.rules[level.key] : undefined) ?? {}

  const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')
  const patchRule = (season: SeasonT, patch: Partial<DeadlineRuleT> | null) =>
    setDraft((d) => {
      if (!d) return d
      const rules = { ...d.rules }
      if (patch === null) delete rules[season]
      else rules[season] = { month: 12, day: 1, yearOffset: -1, ...rules[season], ...patch }
      return { ...d, rules }
    })

  const submit = async () => {
    if (!draft) return
    setError(null)
    try {
      await save({ variables: { key: draft.key, name: draft.name, level: level!.key, rules: draft.rules } })
      setDraft(null)
      router.refresh()
    } catch (e) {
      setError(messageOf(e))
    }
  }

  // Levels this deadline has no rules for, which its rules here can be copied to.
  const copyTargets = (t: DeadlineTypeRow) => activeLevels.filter((l) => l.key !== level?.key && Object.keys(t.rules[l.key] ?? {}).length === 0)

  const submitCopy = async () => {
    if (!copyDraft || !level) return
    setCopyError(null)
    try {
      await copyRules({ variables: { key: copyDraft.type.key, fromLevel: level.key, toLevel: copyDraft.toLevel } })
      setLevelKey(copyDraft.toLevel)
      setCopyDraft(null)
      router.refresh()
    } catch (e) {
      setCopyError(messageOf(e))
    }
  }

  const archiveType = async (key: string) => {
    setPageError(null)
    try {
      await archive({ variables: { key } })
      router.refresh()
    } catch (e) {
      setPageError(messageOf(e))
    }
  }

  const restore = async (t: DeadlineTypeRow) => {
    setPageError(null)
    try {
      // Saving brings a deadline back, with the rules it had for the degree level on screen (or the first level it has rules for).
      const lv = level && t.rules[level.key] ? level.key : Object.keys(t.rules)[0]
      if (!lv) return
      await save({ variables: { key: t.key, name: t.name, level: lv, rules: t.rules[lv]! } })
      router.refresh()
    } catch (e) {
      setPageError(messageOf(e))
    }
  }

  const submitLevel = async () => {
    if (!levelDraft) return
    setLevelError(null)
    try {
      await saveLevel({ variables: { key: levelDraft.key, name: levelDraft.name } })
      if (levelDraft.isNew) setLevelKey(levelDraft.key)
      setLevelDraft(null)
      router.refresh()
    } catch (e) {
      setLevelError(messageOf(e))
    }
  }

  const archiveCurrentLevel = async () => {
    if (!level) return
    setPageError(null)
    try {
      await archiveLevel({ variables: { key: level.key } })
      setLevelKey('')
      router.refresh()
    } catch (e) {
      setPageError(messageOf(e))
    }
  }

  return (
    <Stack gap="6">
      <Box>
        <Text fontSize="sm" fontWeight="medium" mb="2">Degree level</Text>
        <Flex gap="2" wrap="wrap" align="center">
          {activeLevels.map((l) => (
            <Button key={l.key} size="sm" variant={l.key === level?.key ? 'solid' : 'outline'} onClick={() => setLevelKey(l.key)}>{l.name}</Button>
          ))}
          <Button size="sm" variant="ghost" onClick={() => { setLevelError(null); setLevelDraft({ key: '', name: '', isNew: true }) }}>Add a degree level</Button>
        </Flex>
        {level && (
          <Flex gap="2" mt="2" align="center">
            <Text fontSize="xs" color="gray.600">{level.inUse > 0 ? `${level.inUse} roadmap${level.inUse === 1 ? '' : 's'} use${level.inUse === 1 ? 's' : ''} this level.` : 'No roadmaps use this level yet.'}</Text>
            <Button size="2xs" variant="ghost" onClick={() => { setLevelError(null); setLevelDraft({ key: level.key, name: level.name, isNew: false }) }}>Rename</Button>
            <Button size="2xs" variant="ghost" onClick={() => void archiveCurrentLevel()} title={level.inUse > 0 ? 'Roadmaps still use this level, so it cannot be archived yet' : 'Stop offering this degree level'}>Archive level</Button>
          </Flex>
        )}
      </Box>

      <Flex justify="space-between" align="flex-end" gap="4" wrap="wrap">
        <Field.Root w="auto">
          <Field.Label fontSize="sm" fontWeight="medium">Show the dates for the year</Field.Label>
          <Input w="120px" type="number" min={2000} max={2200} value={year} onChange={(e) => setYear(e.target.value)} borderColor="gray.400" />
          <Field.HelperText fontSize="xs">For example 2027 shows the dates of Fall 2027, Spring 2027 and Summer 2027.</Field.HelperText>
        </Field.Root>
        <Button disabled={!level} onClick={() => { setError(null); setDraft({ key: '', name: '', isNew: true, rules: { fall: { month: 12, day: 1, yearOffset: -1 } } }) }}>Add a deadline</Button>
      </Flex>

      {pageError && <Text role="alert" color="fg.error" fontSize="sm">{pageError}</Text>}

      <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflow="hidden">
        <Table.Root size="lg">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader pl="6" fontWeight="medium" color="gray.700">Deadline</Table.ColumnHeader>
              {SEASONS.map((s) => (
                <Table.ColumnHeader key={s} fontWeight="medium" color="gray.700">{SEASON_NAMES[s]}{yearOk ? ` ${yearNumber}` : ''}</Table.ColumnHeader>
              ))}
              <Table.ColumnHeader />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {active.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={5} pl="6" color="gray.700">{level ? 'No deadlines yet. Add one to get started.' : 'Add a degree level first.'}</Table.Cell>
              </Table.Row>
            )}
            {active.map((t) => (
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
                <Table.Cell textAlign="end" pr="6" verticalAlign="top">
                  <Flex gap="2" justify="flex-end">
                    <Button size="sm" variant="outline" onClick={() => { setError(null); setDraft({ key: t.key, name: t.name, isNew: false, rules: t.rules }) }}>Edit</Button>
                    {Object.keys(rulesOf(t)).length > 0 && copyTargets(t).length > 0 && (
                      <Button size="sm" variant="ghost" title="Start another degree level with these rules" onClick={() => { setCopyError(null); setCopyDraft({ type: t, toLevel: copyTargets(t)[0]!.key }) }}>Copy to level</Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => void archiveType(t.key)} title={t.inUse > 0 ? 'Steps still use this deadline, so it cannot be archived yet' : 'Stop offering this deadline for every degree level'}>Archive</Button>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      </Box>

      <Text fontSize="sm" color="gray.700" maxW="720px">
        Changing a rule here does not move dates that roadmaps already have. It applies to terms set from now on, and to <b>Reset</b> in a roadmap&apos;s Term dialog.
      </Text>

      {archived.length > 0 && (
        <Box>
          <Text fontWeight="semibold" mb="2">Archived</Text>
          <Stack gap="2">
            {archived.map((t) => (
              <Flex key={t.key} align="center" gap="3">
                <Text>{t.name}</Text>
                <Badge variant="outline">Archived</Badge>
                <Button size="xs" variant="outline" onClick={() => void restore(t)}>Restore</Button>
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
              maxW="640px"
              onSubmit={(e: React.FormEvent) => {
                e.preventDefault()
                void submit()
              }}
            >
              <Dialog.Header>
                <Dialog.Title>{draft?.isNew ? `Add a deadline for ${level?.name}` : `${draft?.name}, ${level?.name}`}</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                {draft && (
                  <Stack gap="5">
                    <Field.Root required>
                      <Field.Label>Name</Field.Label>
                      <Input
                        value={draft.name}
                        placeholder="Priority deadline"
                        onChange={(e) => setDraft({ ...draft, name: e.target.value, key: draft.isNew ? keyFrom(e.target.value) : draft.key })}
                        borderColor="gray.400"
                      />
                      <Field.HelperText fontSize="xs">
                        {draft.isNew ? (draft.key ? `Saved as “${draft.key}”. It cannot be changed later.` : 'Shown to editors and on the Term dialog.') : 'The name is the same for every degree level. Untick every season to remove this deadline from this level.'}
                      </Field.HelperText>
                    </Field.Root>
                    <Stack gap="3">
                      <Text fontSize="sm" fontWeight="medium">When it falls for {level?.name}</Text>
                      {SEASONS.map((s) => {
                        const rule = draft.rules[s]
                        return (
                          <Box key={s} borderWidth="1px" borderColor="gray.200" borderRadius="md" p="3">
                            <Checkbox.Root checked={!!rule} onCheckedChange={(e) => patchRule(s, e.checked ? {} : null)}>
                              <Checkbox.HiddenInput />
                              <Checkbox.Control />
                              <Checkbox.Label fontWeight="medium">{SEASON_NAMES[s]} term</Checkbox.Label>
                            </Checkbox.Root>
                            {rule && (
                              <>
                                <Flex gap="2" mt="3" wrap="wrap">
                                  <NativeSelect.Root w="150px">
                                    <NativeSelect.Field value={rule.month} onChange={(e) => patchRule(s, { month: Number(e.target.value) })} aria-label={`${SEASON_NAMES[s]} month`}>
                                      {MONTHS.map((m, i) => (
                                        <option key={m} value={i + 1}>{m}</option>
                                      ))}
                                    </NativeSelect.Field>
                                    <NativeSelect.Indicator />
                                  </NativeSelect.Root>
                                  <Input w="80px" type="number" min={1} max={31} value={rule.day} onChange={(e) => patchRule(s, { day: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })} aria-label={`${SEASON_NAMES[s]} day`} />
                                  <NativeSelect.Root flex="1" minW="200px">
                                    <NativeSelect.Field value={rule.yearOffset} onChange={(e) => patchRule(s, { yearOffset: Number(e.target.value) })} aria-label={`${SEASON_NAMES[s]} year`}>
                                      {YEAR_OFFSETS.map(([o, label]) => (
                                        <option key={o} value={o}>in {label}</option>
                                      ))}
                                    </NativeSelect.Field>
                                    <NativeSelect.Indicator />
                                  </NativeSelect.Root>
                                </Flex>
                                {yearOk && (
                                  <Text fontSize="xs" color="gray.600" mt="2">
                                    For {SEASON_NAMES[s]} {yearNumber}: {niceDate(ruleDate(rule, { season: s, year: yearNumber }))}
                                  </Text>
                                )}
                              </>
                            )}
                          </Box>
                        )
                      })}
                    </Stack>
                    {error && <Text role="alert" color="fg.error" fontSize="sm">{error}</Text>}
                  </Stack>
                )}
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" type="button" onClick={() => setDraft(null)}>Cancel</Button>
                <Button type="submit" loading={saving.loading} disabled={!draft?.name.trim() || !draft?.key || (draft.isNew && Object.keys(draft.rules).length === 0)}>Save</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
      <Dialog.Root open={copyDraft !== null} onOpenChange={(e) => !e.open && setCopyDraft(null)}>
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content
              as="form"
              onSubmit={(e: React.FormEvent) => {
                e.preventDefault()
                void submitCopy()
              }}
            >
              <Dialog.Header>
                <Dialog.Title>Copy {copyDraft?.type.name} to another level</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                {copyDraft && (
                  <Stack gap="3">
                    <Field.Root required>
                      <Field.Label>Copy the {level?.name} rules to</Field.Label>
                      <NativeSelect.Root>
                        <NativeSelect.Field value={copyDraft.toLevel} onChange={(e) => setCopyDraft({ ...copyDraft, toLevel: e.target.value })} borderColor="gray.400">
                          {copyTargets(copyDraft.type).map((l) => (
                            <option key={l.key} value={l.key}>{l.name}</option>
                          ))}
                        </NativeSelect.Field>
                        <NativeSelect.Indicator />
                      </NativeSelect.Root>
                      <Field.HelperText fontSize="xs">Only levels with no rules for this deadline are listed. Adjust the dates for the new level afterwards with Edit.</Field.HelperText>
                    </Field.Root>
                    {copyError && <Text role="alert" color="fg.error" fontSize="sm">{copyError}</Text>}
                  </Stack>
                )}
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" type="button" onClick={() => setCopyDraft(null)}>Cancel</Button>
                <Button type="submit" loading={copying.loading}>Copy rules</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
      <Dialog.Root open={levelDraft !== null} onOpenChange={(e) => !e.open && setLevelDraft(null)}>
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content
              as="form"
              onSubmit={(e: React.FormEvent) => {
                e.preventDefault()
                void submitLevel()
              }}
            >
              <Dialog.Header>
                <Dialog.Title>{levelDraft?.isNew ? 'Add a degree level' : 'Rename the degree level'}</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                {levelDraft && (
                  <Stack gap="3">
                    <Field.Root required>
                      <Field.Label>Name</Field.Label>
                      <Input
                        value={levelDraft.name}
                        placeholder="Master's"
                        onChange={(e) => setLevelDraft({ ...levelDraft, name: e.target.value, key: levelDraft.isNew ? keyFrom(e.target.value) : levelDraft.key })}
                        borderColor="gray.400"
                      />
                      <Field.HelperText fontSize="xs">
                        {levelDraft.isNew
                          ? levelDraft.key ? `Saved as “${levelDraft.key}”. It cannot be changed later. Its deadlines start empty.` : 'Shown when creating a roadmap.'
                          : 'Roadmaps of this level show the new name once their term is next saved.'}
                      </Field.HelperText>
                    </Field.Root>
                    {levelError && <Text role="alert" color="fg.error" fontSize="sm">{levelError}</Text>}
                  </Stack>
                )}
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" type="button" onClick={() => setLevelDraft(null)}>Cancel</Button>
                <Button type="submit" loading={savingLevel.loading} disabled={!levelDraft?.name.trim() || !levelDraft?.key}>Save</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Stack>
  )
}

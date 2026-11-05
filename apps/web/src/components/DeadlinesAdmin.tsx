'use client'

import { Button, Field, Flex, Input, Stack, Text } from '@chakra-ui/react'
import { ArchivedList } from './deadlines/ArchivedList'
import { CopyRulesDialog } from './deadlines/CopyRulesDialog'
import { DeadlineDialog } from './deadlines/DeadlineDialog'
import { DeadlineTable } from './deadlines/DeadlineTable'
import { LevelDialog } from './deadlines/LevelDialog'
import { LevelPicker } from './deadlines/LevelPicker'
import type { DeadlineTypeRow, LevelRow } from './deadlines/types'
import { useDeadlinesAdmin } from './deadlines/useDeadlinesAdmin'

export type { DeadlineTypeRow, LevelRow, SeasonRules } from './deadlines/types'

/**
 * The deadline kinds for one degree level at a time, one row each, with the date each season's rule gives for a chosen year.
 * Add, change and archive deadlines from here, and manage the list of degree levels.
 */
export function DeadlinesAdmin({ types, levels }: { types: DeadlineTypeRow[]; levels: LevelRow[] }) {
  const s = useDeadlinesAdmin(types, levels)
  return (
    <Stack gap="6">
      <LevelPicker
        levels={s.activeLevels}
        level={s.level}
        onSelect={s.setLevelKey}
        onAdd={() => { s.setLevelError(null); s.setLevelDraft({ key: '', name: '', abbreviation: '', isNew: true }) }}
        onRename={() => { if (s.level) { s.setLevelError(null); s.setLevelDraft({ key: s.level.key, name: s.level.name, abbreviation: s.level.abbreviation ?? '', isNew: false }) } }}
        onArchive={() => void s.archiveCurrentLevel()}
      />

      <Flex justify="space-between" align="flex-end" gap="4" wrap="wrap">
        <Field.Root w="auto">
          <Field.Label fontSize="sm" fontWeight="medium">Show the dates for the year</Field.Label>
          <Input w="120px" type="number" min={2000} max={2200} value={s.year} onChange={(e) => s.setYear(e.target.value)} borderColor="gray.400" />
          <Field.HelperText fontSize="xs">For example 2027 shows the dates of Fall 2027, Spring 2027 and Summer 2027.</Field.HelperText>
        </Field.Root>
        <Button disabled={!s.level} onClick={() => { s.setError(null); s.setDraft({ key: '', name: '', isNew: true, rules: { fall: { month: 12, day: 1, yearOffset: -1 } } }) }}>Add a deadline</Button>
      </Flex>

      {s.pageError && <Text role="alert" color="fg.error" fontSize="sm">{s.pageError}</Text>}

      <DeadlineTable
        types={s.active}
        level={s.level}
        yearOk={s.yearOk}
        yearNumber={s.yearNumber}
        rulesOf={s.rulesOf}
        canCopy={(t) => s.copyTargets(t).length > 0}
        onEdit={(t) => { s.setError(null); s.setDraft({ key: t.key, name: t.name, isNew: false, rules: t.rules }) }}
        onCopy={(t) => { s.setCopyError(null); s.setCopyDraft({ type: t, toLevel: s.copyTargets(t)[0]!.key }) }}
        onArchive={(key) => void s.archiveType(key)}
      />

      <Text fontSize="sm" color="gray.700" maxW="720px">
        Changing a rule here does not move dates that roadmaps already have. It applies to terms set from now on, and to <b>Reset</b> in a roadmap&apos;s Term dialog.
      </Text>

      {s.archived.length > 0 && <ArchivedList types={s.archived} onRestore={(t) => void s.restore(t)} />}

      <DeadlineDialog draft={s.draft} setDraft={s.setDraft} level={s.level} yearOk={s.yearOk} yearNumber={s.yearNumber} error={s.error} saving={s.saving} patchRule={s.patchRule} onSubmit={() => void s.submit()} />
      <CopyRulesDialog draft={s.copyDraft} setDraft={s.setCopyDraft} level={s.level} targets={s.copyTargets} error={s.copyError} copying={s.copying} onSubmit={() => void s.submitCopy()} />
      <LevelDialog draft={s.levelDraft} setDraft={s.setLevelDraft} error={s.levelError} saving={s.savingLevel} onSubmit={() => void s.submitLevel()} />
    </Stack>
  )
}

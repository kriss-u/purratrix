import { useMutation } from '@apollo/client/react'
import type { DeadlineRuleT, SeasonT } from '@purratrix/graph-core'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ArchiveDeadlineTypeMutation, ArchiveDegreeLevelMutation, CopyDeadlineRulesMutation, SaveDeadlineTypeMutation, SaveDegreeLevelMutation } from './mutations'
import type { DeadlineTypeRow, Draft, LevelDraft, LevelRow, SeasonRules } from './types'

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

/** All the state and server actions of the deadlines page: the chosen level and year, the three dialogs, and archive and restore. */
export function useDeadlinesAdmin(types: DeadlineTypeRow[], levels: LevelRow[]) {
  const router = useRouter()
  const [save, saving] = useMutation(SaveDeadlineTypeMutation)
  const [copyRules, copying] = useMutation(CopyDeadlineRulesMutation)
  const [archive] = useMutation(ArchiveDeadlineTypeMutation)
  const [saveLevel, savingLevel] = useMutation(SaveDegreeLevelMutation)
  const [archiveLevel] = useMutation(ArchiveDegreeLevelMutation)

  const [copyDraft, setCopyDraft] = useState<{ type: DeadlineTypeRow; toLevel: string } | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)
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
      await saveLevel({ variables: { key: levelDraft.key, name: levelDraft.name, abbreviation: levelDraft.abbreviation } })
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

  return {
    activeLevels, level, setLevelKey, year, setYear, yearNumber, yearOk, active, archived, rulesOf, copyTargets, pageError,
    draft, setDraft, error, setError, patchRule, submit, saving: saving.loading,
    copyDraft, setCopyDraft, copyError, setCopyError, submitCopy, copying: copying.loading,
    levelDraft, setLevelDraft, levelError, setLevelError, submitLevel, savingLevel: savingLevel.loading,
    archiveType, restore, archiveCurrentLevel,
  }
}

export type DeadlinesAdminState = ReturnType<typeof useDeadlinesAdmin>

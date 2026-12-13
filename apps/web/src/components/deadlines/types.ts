import type { DeadlineRuleT, SeasonT } from '@purratrix/graph-core'

export type SeasonRules = Partial<Record<SeasonT, DeadlineRuleT>>
export type DeadlineTypeRow = { key: string; name: string; rules: Record<string, SeasonRules>; state: string; inUse: number }
export type LevelRow = { key: string; name: string; abbreviation: string | null; state: string; inUse: number }

/** A deadline being added or edited in its dialog. */
export type Draft = { key: string; name: string; isNew: boolean; rules: SeasonRules }
/** A degree level being added or renamed in its dialog. */
export type LevelDraft = { key: string; name: string; abbreviation: string; isNew: boolean }

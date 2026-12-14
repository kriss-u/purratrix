'use client'

import { Field, Flex, Input, NativeSelect } from '@chakra-ui/react'

/** A period the term list offers. */
export type PeriodOption = {
  /** Its key. */
  key: string
  /** Its name. */
  name: string
  /** `active` or `archived`; archived ones are offered only when already chosen. */
  state?: string
}

/** The term to send to the API; both null for none. */
export type TermVariables = {
  /** The period's key. */
  period: string | null
  /** The year. */
  year: number | null
}

/** The value of the period list for a roadmap with no term yet. */
export const NO_TERM = ''

/**
 * The term fields of the New and Clone roadmap dialogs: a period (or none yet) and a year. A roadmap can be made without a term and given one later in
 * the editor's Term dialog, which suits processes with no yearly cycle.
 */
export function TermPicker({ periods, period, year, onPeriod, onYear, help }: {
  periods: PeriodOption[]
  period: string
  year: string
  onPeriod: (key: string) => void
  onYear: (year: string) => void
  help: string
}) {
  const active = periods.filter((p) => (p.state ?? 'active') === 'active' || p.key === period)
  return (
    <Field.Root>
      <Field.Label>Term</Field.Label>
      <Flex gap="2" w="full">
        <NativeSelect.Root flex="1">
          <NativeSelect.Field value={period} onChange={(e) => onPeriod(e.target.value)} aria-label="Period" borderColor="gray.400">
            <option value={NO_TERM}>No term yet</option>
            {active.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </NativeSelect.Field>
          <NativeSelect.Indicator />
        </NativeSelect.Root>
        {period !== NO_TERM && (
          <Input w="110px" type="number" min={2000} max={2200} value={year} onChange={(e) => onYear(e.target.value)} aria-label="Year" borderColor="gray.400" />
        )}
      </Flex>
      <Field.HelperText>{periods.length === 0 ? 'No periods are set up, so roadmaps have no term. Add periods under Schedules.' : help}</Field.HelperText>
    </Field.Root>
  )
}

/** The period and year to send for a picked term: both null for none, or when the year is not a number. */
export function termVariables(period: string, year: string): TermVariables {
  const y = Number(year)
  return period === NO_TERM || !Number.isInteger(y) ? { period: null, year: null } : { period, year: y }
}

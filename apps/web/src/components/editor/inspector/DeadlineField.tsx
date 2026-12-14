import { Button, Field, Flex, Input, NativeSelect, Stack } from '@chakra-ui/react'
import { DUE_UNITS, dueSentence, resolveDeadline, termLabel, type DueUnit, type Registry, type RelativeDueT } from '@purratrix/graph-core'
import { useTerm } from '../RegistryContext'
import { DateField } from './DateField'
import { daysFromToday, endOfMonth, longDate } from './dates'

/** The deadline type of a step that has a date of its own and follows no kind of deadline. */
const OWN_DATE = 'custom'
/** The value of the "pick a date" choice in the deadline list. It is never saved. */
const PICK_DATE = '__date__'
/** The value of the "depends on the person" choice in the deadline list. It is never saved. */
const PER_PERSON = '__due__'

/** What a deadline change sets: a kind of deadline or a date (`deadline`), or a deadline that depends on the person (`due`). Never both. */
export type DeadlinePatch = {
  /** The kind of deadline the step follows, or its own date; undefined clears it. */
  deadline: StepDeadline | undefined
  /** A deadline that depends on the person; undefined clears it. */
  due: RelativeDueT | undefined
}

/** A step's own deadline: a kind of deadline, and a date for the step alone when it differs from the term's. */
export type StepDeadline = {
  /** The key of the kind of deadline, or `custom` for a date of the step's own. */
  type: string
  /** A date for this step alone, as an ISO date, overriding the term's. */
  date?: string
}

/** A step that a relative deadline can count from, for the list. */
export type AnchorStep = {
  /** The step's id. */
  id: string
  /** Its title. */
  title: string
}

/**
 * A deadline that depends on the person: how long, and from what, either the day they start or the day they finish another step. Readers see a date
 * once they give their start date or mark that step done; until then they see the rule.
 */
function DueField({ due, steps, onChange }: { due: RelativeDueT; steps: AnchorStep[]; onChange: (due: RelativeDueT | undefined) => void }) {
  const anchor = due.step ? steps.find((s) => s.id === due.step) : undefined
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">Deadline</Field.Label>
      <Flex gap="2" w="full">
        <Input
          aria-label="How many"
          type="number"
          min={1}
          max={120}
          w="20"
          value={due.amount}
          onChange={(e) => {
            const n = Math.round(Number(e.target.value))
            if (n >= 1 && n <= 120) onChange({ ...due, amount: n })
          }}
        />
        <NativeSelect.Root flex="1">
          <NativeSelect.Field aria-label="Unit" value={due.unit} onChange={(e) => onChange({ ...due, unit: e.target.value as DueUnit })}>
            {DUE_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </NativeSelect.Field>
          <NativeSelect.Indicator />
        </NativeSelect.Root>
      </Flex>
      <NativeSelect.Root mt="2">
        <NativeSelect.Field
          aria-label="Counted from"
          value={due.after === 'start' ? 'start' : (due.step ?? '')}
          onChange={(e) => {
            const v = e.target.value
            const { step: _drop, ...rest } = due
            onChange(v === 'start' ? { ...rest, after: 'start' } : { ...rest, after: 'step', step: v })
          }}
        >
          <option value="start">after they start</option>
          {due.after === 'step' && !anchor && <option value={due.step ?? ''}>after a step that is gone</option>}
          {steps.map((s) => <option key={s.id} value={s.id}>after they finish “{s.title}”</option>)}
        </NativeSelect.Field>
        <NativeSelect.Indicator />
      </NativeSelect.Root>
      <Field.HelperText fontSize="xs">
        {dueSentence(due, anchor?.title)}. Each reader sees their own date once they say when they started{due.after === 'step' ? ' or mark that step done' : ''}.
      </Field.HelperText>
      <Button size="xs" variant="outline" alignSelf="flex-start" mt="2" onClick={() => onChange(undefined)}>
        Use a deadline from the term instead
      </Button>
    </Field.Root>
  )
}

/**
 * A step's deadline. Either a kind of deadline, whose date comes from the roadmap's term, or a date picked for this step alone.
 * Picking "A different date" swaps the list of kinds for a date picker, and a button there goes back to the list.
 */
export function DeadlineField({ deadline: current, due, steps, registry, onChange: setPatch }: { deadline: { type: string; date?: string } | undefined; due?: RelativeDueT; steps: AnchorStep[]; registry: Registry; onChange: (patch: DeadlinePatch) => void }) {
  // Choosing a kind of deadline or a date always takes off a relative one, and the other way round, so a step never has both.
  const onChange = (d: { type: string; date?: string } | undefined) => setPatch({ deadline: d, due: undefined })
  const deadline = due ? undefined : current
  const { term, schedule, termDates } = useTerm()
  // Every kind of deadline that is not archived can be chosen, in the admin's order; those with a date for this roadmap show it. An archived kind stays
  // listed while a date or this step still uses it.
  const types = Object.values(registry.deadlineTypes ?? {})
    .filter((t) => !t.archived || termDates[t.key] || t.key === deadline?.type)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  const label = term ? termLabel(term, registry.periods) : null
  // A step may carry a kind that is no longer in the registry. It stays selectable so that choosing something else is a deliberate act.
  const known = !deadline || types.some((t) => t.key === deadline.type)
  const resolved = resolveDeadline(deadline, termDates)

  if (due) return <DueField due={due} steps={steps} onChange={(d) => setPatch({ deadline: undefined, due: d })} />

  if (deadline?.date) {
    return (
      <Stack gap="2">
        <DateField
          label="Deadline"
          value={deadline.date}
          shortcuts={[['Tomorrow', () => daysFromToday(1)], ['In 1 week', () => daysFromToday(7)], ['End of month', endOfMonth]]}
          // Clearing the date goes back to the list: to the kind the step had before, or to no deadline.
          onChange={(v) => onChange(v ? { type: deadline.type, date: v } : deadline.type === OWN_DATE ? undefined : { type: deadline.type })}
        />
        <Button size="xs" variant="outline" alignSelf="flex-start" onClick={() => onChange(deadline.type === OWN_DATE ? undefined : { type: deadline.type })}>
          Use a deadline from the term instead
        </Button>
      </Stack>
    )
  }

  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">Deadline</Field.Label>
      <NativeSelect.Root>
        <NativeSelect.Field
          value={deadline?.type ?? ''}
          onChange={(e) => {
            const v = e.target.value
            if (v === PICK_DATE) onChange({ type: OWN_DATE, date: resolved?.date ?? daysFromToday(7) })
            else if (v === PER_PERSON) setPatch({ deadline: undefined, due: { amount: 1, unit: 'years', after: 'start' } })
            else onChange(v ? { type: v } : undefined)
          }}
        >
          <option value="">No deadline</option>
          {!known && deadline && <option value={deadline.type}>{deadline.type}</option>}
          {types.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name}
              {termDates[t.key] ? `: ${longDate(termDates[t.key]!)}` : ''}
            </option>
          ))}
          <option value={PICK_DATE}>A different date…</option>
          <option value={PER_PERSON}>Depends on the person…</option>
        </NativeSelect.Field>
        <NativeSelect.Indicator />
      </NativeSelect.Root>
      {!deadline && types.length === 0 && (
        <Field.HelperText fontSize="xs">
          No kinds of deadline are set up yet. Add them under Admin, Schedules, or pick a date for this step.
        </Field.HelperText>
      )}
      {deadline && (
        <Field.HelperText fontSize="xs">
          {resolved
            ? `Follows the roadmap's term${label ? ` (${label})` : ''}: ${longDate(resolved.date)}. Change it for the whole roadmap under Term.`
            : term
              ? `${label} has no date for this kind of deadline${schedule ? ` in ${schedule.name}` : ''}. Set one under Term, or pick a different date.`
              : 'The roadmap has no term yet. Set one under Term, or pick a different date.'}
        </Field.HelperText>
      )}
    </Field.Root>
  )
}

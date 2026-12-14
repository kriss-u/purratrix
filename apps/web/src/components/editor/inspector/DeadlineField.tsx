import { Button, Field, NativeSelect, Stack } from '@chakra-ui/react'
import { resolveDeadline, termLabel, type Registry } from '@purratrix/graph-core'
import { useTerm } from '../RegistryContext'
import { DateField } from './DateField'
import { daysFromToday, endOfMonth, longDate } from './dates'

/** The deadline type of a step that has a date of its own and follows no kind of deadline. */
const OWN_DATE = 'custom'
/** The value of the "pick a date" choice in the deadline list. It is never saved. */
const PICK_DATE = '__date__'

/**
 * A step's deadline. Either a kind of deadline, whose date comes from the roadmap's term, or a date picked for this step alone.
 * Picking "A different date" swaps the list of kinds for a date picker, and a button there goes back to the list.
 */
export function DeadlineField({ deadline, registry, onChange }: { deadline: { type: string; date?: string } | undefined; registry: Registry; onChange: (d: { type: string; date?: string } | undefined) => void }) {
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

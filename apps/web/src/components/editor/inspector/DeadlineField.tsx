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
  const { term, degreeLevel, termDates } = useTerm()
  // Only the kinds of deadline that the roadmap's degree level has rules for can be chosen.
  const types = Object.values(registry.deadlineTypes ?? {}).filter((t) => (degreeLevel && Object.keys(t.rules[degreeLevel] ?? {}).length > 0) || t.key === deadline?.type)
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
          {degreeLevel ? `No deadlines are set up for ${registry.degreeLevels?.[degreeLevel]?.name ?? 'this degree level'} yet. Add them under Admin, Deadlines, or pick a date for this step.` : 'Choose a degree level under Term to see its deadlines, or pick a date for this step.'}
        </Field.HelperText>
      )}
      {deadline && (
        <Field.HelperText fontSize="xs">
          {resolved
            ? `Follows the roadmap's term${term ? ` (${termLabel(term)})` : ''}: ${longDate(resolved.date)}. Change it for the whole roadmap under Term.`
            : term
              ? `${termLabel(term)} has no date for this kind of deadline. Set one under Term, or pick a different date.`
              : 'The roadmap has no term yet. Set one under Term, or pick a different date.'}
        </Field.HelperText>
      )}
    </Field.Root>
  )
}

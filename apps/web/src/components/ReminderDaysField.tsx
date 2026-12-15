'use client'

import { Checkbox, Fieldset, Flex, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useState } from 'react'
import { graphql } from '@/gql'

const SetReminderDaysMutation = graphql(`
  mutation SetReminderDays($days: [Int!]!) {
    setReminderDays(days: $days) {
      reminderDays
    }
  }
`)

/** The days a person may choose, nearest last, with how each reads. */
const CHOICES: [number, string][] = [
  [30, 'A month before'],
  [14, 'Two weeks before'],
  [7, 'A week before'],
  [3, '3 days before'],
  [1, 'The day before'],
  [0, 'On the day'],
]

/** What the reminder days field starts with. */
export type ReminderDaysFieldProps = {
  /** The days chosen now, such as [14, 3, 1]. */
  initial: number[]
  /** The hour of the person's day reminders come at, for the explanation. */
  hour: number
}

/** When reminder emails come: any of a month to the day itself before each deadline. Saved at each change; at least one stays chosen. */
export function ReminderDaysField({ initial, hour }: ReminderDaysFieldProps) {
  const [days, setDays] = useState(initial)
  const [save, { loading, error }] = useMutation(SetReminderDaysMutation)
  const toggle = async (day: number, on: boolean) => {
    const next = on ? [...days, day] : days.filter((d) => d !== day)
    if (!next.length) return
    setDays(next)
    const result = await save({ variables: { days: next } }).catch(() => null)
    setDays(result?.data ? result.data.setReminderDays.reminderDays : days)
  }
  return (
    // A fieldset, not a field: the heading names the group, and clicking it must not tick the first box.
    <Fieldset.Root id="reminders">
      <Fieldset.Legend fontSize="sm" fontWeight="medium">Deadline reminders</Fieldset.Legend>
      <Flex gap="4" wrap="wrap" mt="1">
        {CHOICES.map(([day, label]) => (
          <Checkbox.Root key={day} size="sm" checked={days.includes(day)} disabled={loading || (days.length === 1 && days.includes(day))} onCheckedChange={(e) => void toggle(day, !!e.checked)}>
            <Checkbox.HiddenInput />
            <Checkbox.Control />
            <Checkbox.Label>{label}</Checkbox.Label>
          </Checkbox.Root>
        ))}
      </Flex>
      <Fieldset.HelperText>
        For roadmaps you turned on “Email me before deadlines”. One email a day at most, from {String(hour).padStart(2, '0')}:00 your time, listing every deadline due a reminder.
      </Fieldset.HelperText>
      {error && <Text role="alert" fontSize="sm" color="red.700">Could not save that. Try again.</Text>}
    </Fieldset.Root>
  )
}

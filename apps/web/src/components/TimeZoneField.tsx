'use client'

import { Field, NativeSelect, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useMemo, useState } from 'react'
import { graphql } from '@/gql'

const SetTimeZoneMutation = graphql(`
  mutation SetProfileTimeZone($timeZone: String) {
    setTimeZone(timeZone: $timeZone) {
      timeZone
    }
  }
`)

/** What the time zone field starts with. */
export type TimeZoneFieldProps = {
  /** The zone the person chose, or null when they follow the site's. */
  initial: string | null
  /** The site's zone, which applies until they choose. */
  siteZone: string
}

/** The person's time zone, saved as soon as they pick one. It decides which day is "today" for them, for done dates and deadline reminders. */
export function TimeZoneField({ initial, siteZone }: TimeZoneFieldProps) {
  const [zone, setZone] = useState(initial ?? '')
  const [save, { loading, error }] = useMutation(SetTimeZoneMutation)
  const zones = useMemo(() => {
    const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
    // A zone saved earlier stays choosable even if this browser's list spells it differently.
    return initial && !all.includes(initial) ? [initial, ...all] : all
  }, [initial])
  return (
    <Field.Root maxW="sm">
      <Field.Label>Time zone</Field.Label>
      <NativeSelect.Root disabled={loading}>
        <NativeSelect.Field
          value={zone}
          borderColor="gray.400"
          onChange={async (e) => {
            const next = e.target.value
            const result = await save({ variables: { timeZone: next || null } }).catch(() => null)
            if (result?.data) setZone(result.data.setTimeZone.timeZone ?? '')
          }}
        >
          <option value="">The site’s ({siteZone})</option>
          {zones.map((z) => (
            <option key={z} value={z}>{z.replaceAll('_', ' ')}</option>
          ))}
        </NativeSelect.Field>
        <NativeSelect.Indicator />
      </NativeSelect.Root>
      <Field.HelperText>Decides which day counts as today for you: when you finish a step, and when a deadline is near.</Field.HelperText>
      {error && <Text role="alert" fontSize="sm" color="red.700">Could not save that. Try again.</Text>}
    </Field.Root>
  )
}

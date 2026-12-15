'use client'

import { Flex, Link, Switch, Text } from '@chakra-ui/react'
import NextLink from 'next/link'

/** What the reminders switch shows and does. */
export type RemindersSwitchProps = {
  /** Whether reminders are on for this roadmap. */
  checked: boolean
  /** Whether a change is being saved. */
  busy: boolean
  /** Whether the last change could not be saved. */
  failed: boolean
  /** Turns reminders on or off. */
  onChange: (on: boolean) => void
}

/** "Email me before deadlines" for one roadmap, with a link to the settings that decide when the emails come. */
export function RemindersSwitch({ checked, busy, failed, onChange }: RemindersSwitchProps) {
  return (
    <Flex align="center" gap="2">
      <Switch.Root size="sm" checked={checked} disabled={busy} onCheckedChange={(e) => onChange(e.checked)}>
        <Switch.HiddenInput />
        <Switch.Control />
        <Switch.Label fontSize="sm">Email me before deadlines</Switch.Label>
      </Switch.Root>
      {checked && (
        <Link asChild fontSize="xs" color="fg.muted">
          <NextLink href="/profile#reminders">When?</NextLink>
        </Link>
      )}
      {failed && <Text role="alert" fontSize="xs" color="red.700">Not saved</Text>}
    </Flex>
  )
}

'use client'

import { useMutation } from '@apollo/client/react'
import { useEffect } from 'react'
import { graphql } from '@/gql'

const SetTimeZoneMutation = graphql(`
  mutation SyncTimeZone($timeZone: String) {
    setTimeZone(timeZone: $timeZone) {
      timeZone
    }
  }
`)

/**
 * Saves the browser's time zone for a signed-in person who hasn't chosen one, so the day they mark a step done, and later when their reminders
 * come, follow their own clock without asking. It runs once: after that the person has a zone, and changes it on their profile.
 */
export function TimeZoneSync(): null {
  const [save] = useMutation(SetTimeZoneMutation)
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (zone) save({ variables: { timeZone: zone } }).catch(() => {
      // Not saved (offline, or a zone the server doesn't know): the site's zone applies, and the next page tries again.
    })
  }, [save])
  return null
}

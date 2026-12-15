'use client'

import { Button, Code, Fieldset, Flex, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useState } from 'react'
import { graphql } from '@/gql'

const CreateFeedMutation = graphql(`
  mutation CreateCalendarFeed {
    createCalendarFeed
  }
`)

const RemoveFeedMutation = graphql(`
  mutation RemoveCalendarFeed {
    removeCalendarFeed
  }
`)

/** What the calendar field starts with. */
export type CalendarFeedFieldProps = {
  /** Whether the person already has a feed. Its address isn't known here: it was shown once, when made. */
  initial: boolean
}

/**
 * The person's private calendar feed. The address is the only key to it, so it is shown once, right after it is made; a person who lost it makes a
 * new one, which also retires the old one.
 */
export function CalendarFeedField({ initial }: CalendarFeedFieldProps) {
  const [has, setHas] = useState(initial)
  const [url, setUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [create, { loading: creating, error: createError }] = useMutation(CreateFeedMutation)
  const [remove, { loading: removing, error: removeError }] = useMutation(RemoveFeedMutation)
  const make = async () => {
    const r = await create().catch(() => null)
    if (r?.data) {
      setUrl(r.data.createCalendarFeed)
      setHas(true)
      setCopied(false)
    }
  }
  return (
    <Fieldset.Root>
      <Fieldset.Legend fontSize="sm" fontWeight="medium">Calendar</Fieldset.Legend>
      <Fieldset.HelperText>
        Subscribe to your deadlines in Google Calendar, Outlook or Apple Calendar: every dated step on the roadmaps you follow, as all-day events, kept up to date.
      </Fieldset.HelperText>
      {url && (
        <Flex direction="column" gap="2" mt="2">
          <Flex gap="2" align="center" wrap="wrap">
            <Code px="2" py="1" fontSize="xs" wordBreak="break-all" data-testid="feed-url">{url}</Code>
            <Button
              size="xs"
              variant="outline"
              onClick={() => void navigator.clipboard?.writeText(url).then(() => setCopied(true)).catch(() => {})}
            >
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </Flex>
          <Text fontSize="xs" color="fg.muted">
            Add it to your calendar app as a calendar “from URL” or “by subscription”. This address won’t be shown again. Anyone who has it can see your deadlines, so keep it to yourself.
          </Text>
        </Flex>
      )}
      <Flex gap="2" mt="2">
        <Button size="sm" variant={has ? 'outline' : 'solid'} loading={creating} onClick={() => void make()}>
          {has ? 'Make a new address' : 'Get a calendar address'}
        </Button>
        {has && (
          <Button
            size="sm"
            variant="ghost"
            loading={removing}
            onClick={() =>
              void remove()
                .then((r) => {
                  if (r.data) {
                    setHas(false)
                    setUrl(null)
                  }
                })
                .catch(() => {})
            }
          >
            Turn off
          </Button>
        )}
      </Flex>
      {has && !url && <Text fontSize="xs" color="fg.muted">Your calendar address is working. A new one stops the old one working.</Text>}
      {(createError || removeError) && <Text role="alert" fontSize="sm" color="red.700">Could not do that. Try again.</Text>}
    </Fieldset.Root>
  )
}

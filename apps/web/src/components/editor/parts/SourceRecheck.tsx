'use client'

import { useMutation, useQuery } from '@apollo/client/react'
import { Button, Field, Flex, HStack, Input, NativeSelect, Stack, Text } from '@chakra-ui/react'
import { useEffect, useState } from 'react'
import { graphql } from '@/gql'

const RecheckQuery = graphql(`
  query SourceRecheck($roadmapId: PublicID!) {
    sourceRecheck(roadmapId: $roadmapId) {
      mode
      days
      checkedAt
    }
  }
`)

const SetRecheck = graphql(`
  mutation SetSourceRecheck($roadmapId: PublicID!, $mode: String, $days: Int) {
    setSourceRecheck(roadmapId: $roadmapId, mode: $mode, days: $days) {
      mode
      days
      checkedAt
    }
  }
`)

const CheckNow = graphql(`
  mutation CheckSourcesNow($roadmapId: PublicID!) {
    checkSourcesNow(roadmapId: $roadmapId) {
      checked
      changed
      failed
      deferred
      run {
        id
      }
    }
  }
`)

/** What the "Check now" result says when pages changed but no run could start. */
const DEFERRED: Record<string, string> = {
  AI_DAILY_LIMIT: 'today’s runs are used up, so the next check will look again.',
  AI_BUSY: 'the assistant is already working on this roadmap, so the next check will look again.',
  AI_DISABLED: 'the assistant is not set up.',
}

/** What the `SourceRecheck` control takes. */
export type SourceRecheckProps = {
  /** The roadmap's public id. */
  roadmapId: string
  /** Called when a check started a run, so the panel shows it. */
  onRunStarted: () => void
}

/** The days a mode starts with when it is first chosen. */
const DEFAULT_DAYS = { every: 7, before_deadline: 14 } as const

/**
 * "Keep up to date" in the assistant panel: how often the roadmap's web pages are fetched again, and a button to check them now. A page whose text
 * changed starts a re-check run; its proposal waits here like any other, and the admin's list marks the roadmap as having a proposal waiting.
 */
export function SourceRecheck({ roadmapId, onRunStarted }: SourceRecheckProps) {
  const { data, refetch } = useQuery(RecheckQuery, { variables: { roadmapId }, fetchPolicy: 'network-only' })
  const [save, saving] = useMutation(SetRecheck)
  const [check, checking] = useMutation(CheckNow)
  const saved = data?.sourceRecheck
  const [mode, setMode] = useState('')
  const [days, setDays] = useState('')
  const [result, setResult] = useState<{ tone: 'error' | 'info'; text: string } | null>(null)
  useEffect(() => {
    setMode(saved?.mode ?? '')
    setDays(saved?.days ? String(saved.days) : '')
  }, [saved?.mode, saved?.days])

  const store = async (nextMode: string, nextDays: string) => {
    const n = Number(nextDays)
    if (nextMode && !(Number.isInteger(n) && n >= 1 && n <= 365)) return setResult({ tone: 'error', text: 'Choose 1 to 365 days.' })
    setResult(null)
    await save({ variables: { roadmapId, mode: nextMode || null, days: nextMode ? n : null } }).catch(() => setResult({ tone: 'error', text: 'Could not save. Try again.' }))
  }

  const checkNow = async () => {
    setResult(null)
    try {
      const r = (await check({ variables: { roadmapId } })).data?.checkSourcesNow
      if (!r) return
      const failed = r.failed.length ? ` Could not read: ${r.failed.join(', ')}.` : ''
      if (!r.changed.length) setResult({ tone: 'info', text: `No changes in ${r.checked} web page${r.checked === 1 ? '' : 's'}.${failed}` })
      else if (r.run) {
        setResult({ tone: 'info', text: `Changed: ${r.changed.join(', ')}. The assistant is checking the roadmap against them.${failed}` })
        onRunStarted()
      } else setResult({ tone: 'error', text: `Changed: ${r.changed.join(', ')}, but ${DEFERRED[r.deferred ?? ''] ?? 'no run could start.'}${failed}` })
      await refetch()
    } catch {
      setResult({ tone: 'error', text: 'Could not check the pages. Try again.' })
    }
  }

  const checkedAt = saved?.checkedAt ? new Date(saved.checkedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : null
  return (
    <Stack gap="2" borderTopWidth="1px" pt="3">
      <Text fontWeight="semibold" fontSize="sm">Keep up to date</Text>
      <Text fontSize="xs" color="fg.muted">
        Fetch the web pages again and, when their text has changed, have the assistant propose updates. Unchanged pages cost nothing.
      </Text>
      <Flex gap="2" align="end" wrap="wrap">
        <Field.Root flex="1" minW="12rem">
          <Field.Label fontSize="xs">Check the pages</Field.Label>
          <NativeSelect.Root size="sm">
            <NativeSelect.Field
              value={mode}
              onChange={(e) => {
                const next = e.target.value
                const d = next ? days || String(DEFAULT_DAYS[next as keyof typeof DEFAULT_DAYS]) : ''
                setMode(next)
                setDays(d)
                void store(next, d)
              }}
            >
              <option value="">Never</option>
              <option value="every">Every few days</option>
              <option value="before_deadline">Before each deadline</option>
            </NativeSelect.Field>
            <NativeSelect.Indicator />
          </NativeSelect.Root>
        </Field.Root>
        {mode && (
          <Field.Root w="7rem">
            <Field.Label fontSize="xs">{mode === 'every' ? 'Every (days)' : 'Days before'}</Field.Label>
            <Input size="sm" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} onBlur={() => days !== String(saved?.days ?? '') && void store(mode, days)} />
          </Field.Root>
        )}
      </Flex>
      <HStack>
        <Button size="xs" variant="outline" onClick={() => void checkNow()} loading={checking.loading} disabled={saving.loading}>
          Check now
        </Button>
        <Text fontSize="xs" color="fg.muted">{checkedAt ? `Last checked ${checkedAt}` : 'Not checked yet'}</Text>
      </HStack>
      {result && (
        <Text fontSize="xs" role={result.tone === 'error' ? 'alert' : 'status'} color={result.tone === 'error' ? 'fg.error' : 'fg.muted'}>
          {result.text}
        </Text>
      )}
    </Stack>
  )
}

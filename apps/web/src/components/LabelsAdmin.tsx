'use client'

import { Button, Field, Flex, Input, Stack, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { LABEL_KEYS, LABELS, MAX_LABEL_LENGTH, type Labels } from '@purratrix/graph-core'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'

const SetLabelsMutation = graphql(`
  mutation SetLabels($labels: JSON!) {
    setLabels(labels: $labels)
  }
`)

/**
 * The words readers see, one field each. An empty field shows the default (its placeholder), so clearing a field is how to go back to it.
 */
export function LabelsAdmin({ labels }: { labels: Labels }) {
  const router = useRouter()
  // A field holds the saved value only when it differs from the default, so an untouched default stays a default if the default ever changes.
  const initial = Object.fromEntries(LABEL_KEYS.map((k) => [k, labels[k] === LABELS[k].fallback ? '' : labels[k]])) as Labels
  const [values, setValues] = useState<Labels>(initial)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [save, { loading }] = useMutation(SetLabelsMutation)
  const changed = LABEL_KEYS.some((k) => values[k].trim() !== initial[k])

  return (
    <Stack
      as="form"
      gap="6"
      maxW="560px"
      onSubmit={async (e: React.FormEvent) => {
        e.preventDefault()
        setMessage(null)
        try {
          await save({ variables: { labels: Object.fromEntries(LABEL_KEYS.map((k) => [k, values[k].trim()])) } })
          setMessage({ ok: true, text: 'Saved. Readers see the new words straight away.' })
          router.refresh()
        } catch (err) {
          setMessage({ ok: false, text: err instanceof Error ? err.message : 'Could not save. Try again.' })
        }
      }}
    >
      {LABEL_KEYS.map((k) => (
        <Field.Root key={k}>
          <Field.Label>{LABELS[k].name}</Field.Label>
          <Input
            value={values[k]}
            maxLength={MAX_LABEL_LENGTH}
            placeholder={LABELS[k].fallback}
            onChange={(e) => setValues({ ...values, [k]: e.target.value })}
            borderColor="gray.400"
          />
          <Field.HelperText>{LABELS[k].help} Leave it empty for “{LABELS[k].fallback}”.</Field.HelperText>
        </Field.Root>
      ))}
      <Flex align="center" gap="4">
        <Button type="submit" loading={loading} disabled={!changed}>Save</Button>
        {message && <Text role={message.ok ? 'status' : 'alert'} fontSize="sm" color={message.ok ? 'fg.muted' : 'fg.error'}>{message.text}</Text>}
      </Flex>
    </Stack>
  )
}

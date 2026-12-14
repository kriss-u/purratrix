'use client'

import { Stack, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import type { Answers, Attributes } from '@purratrix/graph-core'
import { useState } from 'react'
import { FacetQuestions } from '@/components/FacetQuestions'
import { graphql } from '@/gql'

const SaveAnswersMutation = graphql(`
  mutation SaveProfileAnswers($answers: JSON!) {
    saveAnswers(answers: $answers) {
      answers
    }
  }
`)

/** Every question we can ask, with the person's current values. Each press saves at once; values set by an admin or by sign-in are shown, not asked. */
export function ProfileForm({ initial, attributes }: { initial: Answers; attributes: Attributes }) {
  const locked = new Set(Object.keys(attributes).filter((k) => (attributes[k]!.source ?? 'self') !== 'self'))
  const [answers, setAnswers] = useState(initial)
  const [save, { loading, error }] = useMutation(SaveAnswersMutation)
  return (
    <Stack gap="4">
      <FacetQuestions
        facets={Object.keys(attributes)}
        attributes={attributes}
        locked={locked}
        answers={answers}
        busy={loading}
        onAnswer={async (facet, value) => {
          const result = await save({ variables: { answers: { [facet]: value } } }).catch(() => null)
          if (result?.data) setAnswers(result.data.saveAnswers.answers as Answers)
        }}
      />
      {error && <Text role="alert" fontSize="sm" color="red.700">Could not save that. Try again.</Text>}
    </Stack>
  )
}

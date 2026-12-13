'use client'

import { Stack, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { FACETS, type Answers } from '@purratrix/graph-core'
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

/** Every question we can ask, with the student's current answers. Each press saves at once. */
export function ProfileForm({ initial }: { initial: Answers }) {
  const [answers, setAnswers] = useState(initial)
  const [save, { loading, error }] = useMutation(SaveAnswersMutation)
  return (
    <Stack gap="4">
      <FacetQuestions
        facets={Object.keys(FACETS)}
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

'use client'

import { Button, Flex, Stack, Text } from '@chakra-ui/react'
import { FACETS, type Answers } from '@ecm/graph-core'

/**
 * One question for each listed facet, answered by pressing a value. The questions and their choices come from the shared facet list,
 * so adding a facet there adds the question here, in the onboarding prompt and on the profile page alike.
 */
export function FacetQuestions({ facets, answers, busy, onAnswer }: { facets: string[]; answers: Answers; busy?: boolean; onAnswer: (facet: string, value: string) => void }) {
  return (
    <Stack gap="4">
      {facets.map((key) => {
        const spec = FACETS[key]
        if (!spec) return null
        return (
          <Stack key={key} gap="2" role="group" aria-label={spec.question}>
            <Text fontWeight="medium">{spec.question}</Text>
            <Flex gap="2" wrap="wrap">
              {Object.entries(spec.values).map(([value, label]) => (
                <Button key={value} size="sm" variant={answers[key] === value ? 'solid' : 'outline'} aria-pressed={answers[key] === value} disabled={busy} onClick={() => onAnswer(key, value)}>
                  {label}
                </Button>
              ))}
            </Flex>
          </Stack>
        )
      })}
    </Stack>
  )
}

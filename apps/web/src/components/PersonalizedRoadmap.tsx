'use client'

import { Box, Button, Flex, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { FACETS, facetsUsed, matchesCondition, type Answers, type CompiledGraph, type Registry } from '@ecm/graph-core'
import NextLink from 'next/link'
import { usePathname } from 'next/navigation'
import { useMemo, useState } from 'react'
import { FacetQuestions } from '@/components/FacetQuestions'
import { RoadmapGraphPanel } from '@/components/RoadmapGraphPanel'
import { graphql } from '@/gql'

const SaveAnswersMutation = graphql(`
  mutation SaveAnswers($answers: JSON!) {
    saveAnswers(answers: $answers) {
      answers
    }
  }
`)

export type PersonalViewer = { role: string; answers: Answers } | null

/**
 * The roadmap graph for one reader. Steps that do not apply to a signed-in student are drawn faded (or left out, if they choose), and the student is
 * asked only the questions this roadmap's steps depend on, once. Visitors who are not signed in see every step as drawn, with an invitation to sign in.
 */
export function PersonalizedRoadmap({ graph, registry, title, viewer }: { graph: CompiledGraph; registry: Registry; title: string; viewer: PersonalViewer }) {
  const path = usePathname()
  const [answers, setAnswers] = useState<Answers>(viewer?.answers ?? {})
  const [onlyMine, setOnlyMine] = useState(false)
  const [editing, setEditing] = useState(false)
  const [skipped, setSkipped] = useState(false)
  const [save, { loading, error }] = useMutation(SaveAnswersMutation)

  const isStudent = viewer?.role === 'student'
  const used = useMemo(() => facetsUsed(graph.nodes.map((n) => n.condition)), [graph])
  const missing = used.filter((f) => !answers[f])
  const notForMe = useMemo(() => new Set(isStudent ? graph.nodes.filter((n) => !matchesCondition(n.condition, answers)).map((n) => n.id) : []), [graph, answers, isStudent])
  const view = useMemo(() => (notForMe.size ? (onlyMine ? { hide: notForMe } : { dim: notForMe }) : undefined), [notForMe, onlyMine])

  const answer = async (facet: string, value: string) => {
    const result = await save({ variables: { answers: { [facet]: value } } }).catch(() => null)
    if (result?.data) {
      setAnswers(result.data.saveAnswers.answers as Answers)
      setEditing(false)
    }
  }

  let bar: React.ReactNode = null
  if (used.length && !viewer) {
    bar = (
      <Flex align="center" gap="3" wrap="wrap">
        <Text fontSize="sm">Some steps depend on your situation. Sign in to see this roadmap for you.</Text>
        <Button asChild size="xs"><NextLink href={`/signin?next=${encodeURIComponent(path)}`}>Sign in</NextLink></Button>
        <Button asChild size="xs" variant="outline"><NextLink href={`/signup?next=${encodeURIComponent(path)}`}>Create account</NextLink></Button>
      </Flex>
    )
  } else if (isStudent && used.length && ((missing.length && !skipped) || editing)) {
    bar = (
      <Flex align="flex-end" gap="6" wrap="wrap">
        <Box>
          <Text fontSize="sm" color="gray.600" mb="2">{editing ? 'Update your answers.' : 'Two seconds: this roadmap has steps that depend on your situation.'}</Text>
          <FacetQuestions facets={editing ? used : missing} answers={answers} busy={loading} onAnswer={answer} />
          {error && <Text role="alert" fontSize="sm" color="red.700" mt="2">Could not save that. Try again.</Text>}
        </Box>
        <Button size="xs" variant="ghost" onClick={() => (editing ? setEditing(false) : setSkipped(true))}>{editing ? 'Cancel' : 'Skip for now'}</Button>
      </Flex>
    )
  } else if (isStudent && used.length && !missing.length) {
    bar = (
      <Flex align="center" gap="3" wrap="wrap">
        <Text fontSize="sm">
          Showing steps for: <strong>{used.map((f) => FACETS[f]?.values[answers[f]!] ?? answers[f]).join(', ')}</strong>
        </Text>
        <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>Change</Button>
        {notForMe.size > 0 && (
          <Button size="xs" variant={onlyMine ? 'solid' : 'outline'} aria-pressed={onlyMine} onClick={() => setOnlyMine((v) => !v)}>
            {onlyMine ? 'Show all steps' : `Hide ${notForMe.size} step${notForMe.size === 1 ? '' : 's'} not for me`}
          </Button>
        )}
      </Flex>
    )
  }

  return (
    <>
      {bar && (
        <Box px="4" py="3" borderTopWidth="1px" borderColor="border.muted" bg="gray.50">
          {bar}
        </Box>
      )}
      <RoadmapGraphPanel graph={graph} registry={registry} view={view} title={title} />
    </>
  )
}

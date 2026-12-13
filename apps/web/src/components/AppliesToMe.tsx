'use client'

import { Box, Link, Text } from '@chakra-ui/react'
import { audienceLabel, clauseMatches, matchesCondition, type Answers, type Attributes, type CompiledNode } from '@purratrix/graph-core'
import NextLink from 'next/link'
import { FacetQuestions } from '@/components/FacetQuestions'

/**
 * "Does this apply to me?" in a step's drawer, as in the hi-fi. For a step that depends on who the student is, it asks the question right here and says
 * whether the step is for them. The answer goes to their profile (or, for a visitor who is not signed in, is kept for this visit), and the map redraws.
 */
export function AppliesToMe({ node, attributes, locked, answers, signedIn, signInHref, busy, onAnswer }: { node: CompiledNode; attributes: Attributes; locked: ReadonlySet<string>; answers: Answers; signedIn: boolean; signInHref: string; busy?: boolean; onAnswer: (facet: string, value: string) => void }) {
  if (!node.condition?.length) return null
  const facets = [...new Set(node.condition.map((c) => c.facet))]
  const answered = node.condition.every((c) => clauseMatches(c, answers) !== undefined)
  const applies = matchesCondition(node.condition, answers)
  const who = audienceLabel(node.condition, attributes)
  const tone = !answered ? { bg: 'gray.50', border: 'gray.200', color: 'gray.700' } : applies ? { bg: 'green.50', border: 'green.300', color: 'green.900' } : { bg: 'gray.100', border: 'gray.300', color: 'gray.800' }
  return (
    <Box>
      <Text fontWeight="semibold" mb="2">Does this apply to me?</Text>
      <Box borderWidth="1px" borderColor="gray.200" borderRadius="lg" p="4" bg="gray.50">
        <FacetQuestions facets={facets} attributes={attributes} locked={locked} answers={answers} busy={busy} onAnswer={onAnswer} />
        <Box mt="4" px="3" py="2.5" borderRadius="md" borderWidth="1px" bg={tone.bg} borderColor={tone.border} color={tone.color} aria-live="polite">
          <Text fontSize="sm" fontWeight={answered ? 'semibold' : 'normal'}>
            {!answered ? 'Answer to see if this applies to you.' : applies ? 'This step applies to you.' : 'This step does not apply to you.'}
          </Text>
          <Text fontSize="xs" mt="0.5">This step is for: {who}.</Text>
        </Box>
        {!signedIn && (
          <Text fontSize="xs" color="gray.600" mt="3">
            Your answer is kept for this visit only. <Link asChild textDecoration="underline"><NextLink href={signInHref}>Sign in</NextLink></Link> to save it to your profile.
          </Text>
        )}
      </Box>
    </Box>
  )
}

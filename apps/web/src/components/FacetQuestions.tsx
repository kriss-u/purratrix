'use client'

import { Button, Flex, IconButton, Input, Stack, Text } from '@chakra-ui/react'
import type { Answers, AttributeSpec, Attributes } from '@purratrix/graph-core'
import { useState } from 'react'
import { PencilIcon } from '@/components/editor/icons'

/**
 * The answer to a number question (a GPA). Until it is answered it is a small field and a Save button. Once saved it is just the number with an edit
 * icon, which brings the field back (the parent re-creates this when the saved value changes).
 */
function NumberAnswer({ facet, spec, value, busy, onAnswer }: { facet: string; spec: AttributeSpec; value?: string; busy?: boolean; onAnswer: (facet: string, value: string) => void }) {
  const [text, setText] = useState(value ?? '')
  const [editing, setEditing] = useState(value === undefined)
  const n = Number(text)
  const valid = text.trim() !== '' && Number.isFinite(n) && n >= (spec.min ?? -Infinity) && n <= (spec.max ?? Infinity)
  if (!editing) {
    return (
      <Flex align="center" gap="1">
        <Text fontWeight="semibold">{value}</Text>
        <IconButton size="xs" variant="ghost" aria-label={`Edit ${spec.name}`} onClick={() => setEditing(true)}><PencilIcon size={14} /></IconButton>
      </Flex>
    )
  }
  return (
    <Flex
      as="form"
      gap="2"
      align="center"
      onSubmit={(e: React.FormEvent) => {
        e.preventDefault()
        if (valid) onAnswer(facet, text.trim())
      }}
    >
      <Input size="sm" w="24" type="number" inputMode="decimal" step="any" min={spec.min} max={spec.max} placeholder={spec.placeholder} aria-label={spec.name} value={text} onChange={(e) => setText(e.target.value)} borderColor="gray.400" bg="white" />
      <Button type="submit" size="sm" disabled={!valid || busy || text.trim() === value} loading={busy}>Save</Button>
      {value !== undefined && <Button size="sm" variant="ghost" onClick={() => { setText(value); setEditing(false) }}>Cancel</Button>}
    </Flex>
  )
}

/**
 * One question for each listed attribute, answered by pressing a choice or typing a number, each beside a short label (the full question is its tooltip).
 * The questions and their choices are the attributes editors defined. A `locked` attribute (set by an admin or by sign-in) shows its value without letting
 * the person change it.
 */
export function FacetQuestions({ facets, attributes, locked, answers, busy, onAnswer }: { facets: string[]; attributes: Attributes; locked?: ReadonlySet<string>; answers: Answers; busy?: boolean; onAnswer: (facet: string, value: string) => void }) {
  return (
    <Stack gap="4">
      {facets.map((key) => {
        const spec = attributes[key]
        if (!spec) return null
        if (locked?.has(key)) {
          const value = answers[key]
          return (
            <Flex key={key} role="group" aria-label={spec.question} align="center" justify="space-between" gap="2" columnGap="4" wrap="wrap">
              <Text fontWeight="medium" fontSize="sm" flex="1 1 60px" title={spec.question}>{spec.name}</Text>
              <Text fontSize="sm" title={spec.source === 'idp' ? 'Set from your sign-in' : 'Set by an administrator'} color={value === undefined ? 'fg.muted' : undefined} fontWeight={value === undefined ? 'normal' : 'semibold'}>
                {value === undefined ? 'Not set' : spec.kind === 'number' ? value : (spec.values[value] ?? value)}
              </Text>
            </Flex>
          )
        }
        return (
          // The question and its answer share a line; if there is not room, the answer drops under the question.
          <Flex key={key} role="group" aria-label={spec.question} align="center" justify="space-between" gap="2" columnGap="4" wrap="wrap">
            <Text fontWeight="medium" fontSize="sm" flex="1 1 60px" title={spec.question}>{spec.name}</Text>
            {spec.kind === 'number' ? (
              <NumberAnswer key={answers[key] ?? ''} facet={key} spec={spec} value={answers[key]} busy={busy} onAnswer={onAnswer} />
            ) : (
              <Flex gap="2" flex="none">
                {Object.entries(spec.values).map(([value, label]) => (
                  <Button key={value} size="sm" variant={answers[key] === value ? 'solid' : 'outline'} aria-pressed={answers[key] === value} disabled={busy} onClick={() => onAnswer(key, value)}>
                    {label}
                  </Button>
                ))}
              </Flex>
            )}
          </Flex>
        )
      })}
    </Stack>
  )
}

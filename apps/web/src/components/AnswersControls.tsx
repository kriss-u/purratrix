'use client'

import { Badge, Button, Checkbox, Flex, Popover, Portal, Text } from '@chakra-ui/react'
import { useState } from 'react'
import { FACETS, type Answers } from '@ecm/graph-core'
import { FacetQuestions } from '@/components/FacetQuestions'

/** The words for one answer on a chip: "International", or "High school GPA 3.4". */
function chipText(facet: string, answer: string): string {
  const spec = FACETS[facet]
  return spec?.kind === 'number' ? `${spec.noun} ${answer}` : (spec?.values[answer] ?? answer)
}

/**
 * The reader's answers, small enough to sit beside the roadmap title (hi-fi RM-03): a tag for each answer, a button that opens the questions in a
 * popover (the first time it is "Personalize this roadmap", which also makes the student's own copy), and the checkbox that leaves out the steps that do not apply. Nothing here takes a row of its own.
 */
export function AnswersControls({ used, answers, busy, failed, hidden, onlyMine, showSignIn, signInHref, following, onFollow, onOnlyMine, onAnswer }: {
  used: string[]
  answers: Answers
  busy?: boolean
  failed?: boolean
  hidden: number
  onlyMine: boolean
  showSignIn: boolean
  signInHref: string
  /** For a signed in student: whether they already have their own copy of this roadmap, and how to make it. */
  following: boolean
  onFollow: () => void
  onOnlyMine: (v: boolean) => void
  onAnswer: (facet: string, value: string) => void
}) {
  const [open, setOpen] = useState(false)
  if (!used.length) return null
  const answered = used.filter((f) => answers[f] !== undefined)
  return (
    <Flex align="center" gap="2" wrap="wrap">
      {answered.length > 0 && <Text fontSize="xs" color="fg.muted">Showing for</Text>}
      {/* Plain tags: filled, fully rounded and without a border, so they read as labels and not as buttons. */}
      {answered.map((f) => (
        <Badge key={f} variant="subtle" colorPalette="gray" borderRadius="full" px="2.5" py="0.5" fontSize="xs" fontWeight="medium" cursor="default">
          {chipText(f, answers[f]!)}
        </Badge>
      ))}
      <Popover.Root
        positioning={{ placement: 'bottom-end' }}
        lazyMount
        unmountOnExit
        open={open}
        onOpenChange={(e) => {
          setOpen(e.open)
          // Opening "Personalize this roadmap" is what makes the student's own copy, so it never needs a separate step.
          if (e.open && !showSignIn && !following) onFollow()
        }}
      >
        <Popover.Trigger asChild>
          <Button size="xs" variant="outline">{answered.length || following ? 'Edit answers' : 'Personalize this roadmap'}</Button>
        </Popover.Trigger>
        <Portal>
          <Popover.Positioner>
            <Popover.Content w="320px">
              <Popover.Body>
                <Text fontSize="xs" color="fg.muted" mb="3">
                  {showSignIn ? <>For this visit only. <a href={signInHref} style={{ textDecoration: 'underline' }}>Sign in</a> to save to your profile.</> : 'Saved to your profile. Steps that do not apply are faded.'}
                </Text>
                <FacetQuestions facets={used} answers={answers} busy={busy} onAnswer={onAnswer} />
                {failed && <Text role="alert" fontSize="sm" color="red.700" mt="2">Could not save that. Try again.</Text>}
              </Popover.Body>
            </Popover.Content>
          </Popover.Positioner>
        </Portal>
      </Popover.Root>
      {hidden > 0 && (
        <Checkbox.Root checked={onlyMine} onCheckedChange={(e) => onOnlyMine(!!e.checked)}>
          <Checkbox.HiddenInput />
          <Checkbox.Control />
          <Checkbox.Label fontSize="sm">Hide steps that do not apply ({hidden})</Checkbox.Label>
        </Checkbox.Root>
      )}
    </Flex>
  )
}

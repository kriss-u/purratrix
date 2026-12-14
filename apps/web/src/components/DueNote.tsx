import { Box, Button, Field, Flex, Input, Link, Text } from '@chakra-ui/react'
import type { CompiledNode } from '@purratrix/graph-core'
import { useState } from 'react'

/**
 * In a step's drawer, a deadline that depends on the person: the rule in words and, for a signed in reader, what turns it into their own date. One that
 * counts from the start asks when they started (and lets them change it); one that counts from another step says that marking it done sets the date.
 */
export function DueNote({ node, canTrack, startedOn, signInHref, busy, onStart }: { node: CompiledNode; canTrack: boolean; startedOn: string | null; signInHref: string; busy: boolean; onStart: (date: string | null) => void }) {
  const due = node.due
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(startedOn ?? '')
  if (!due) return null
  const fromStart = due.after === 'start'
  return (
    <Box borderWidth="1px" borderColor="border.muted" borderRadius="md" p="3" role="group" aria-label="Your deadline">
      <Text fontSize="sm" fontWeight="semibold">{due.sentence}</Text>
      {node.deadline && <Text fontSize="sm" color="fg.muted">For you: {node.deadline.label}.</Text>}
      {!canTrack ? (
        <Text fontSize="xs" color="fg.muted" mt="1">
          <Link href={signInHref} color="fuchsia.fg">Sign in</Link> to see your own date.
        </Text>
      ) : fromStart && (editing || !startedOn) ? (
        <Flex
          as="form"
          gap="2"
          mt="2"
          align="flex-end"
          onSubmit={(e) => {
            e.preventDefault()
            if (!value) return
            onStart(value)
            setEditing(false)
          }}
        >
          <Field.Root flex="1">
            <Field.Label fontSize="xs" color="fg.muted">When did you start?</Field.Label>
            <Input size="sm" type="date" value={value} onChange={(e) => setValue(e.target.value)} />
          </Field.Root>
          <Button size="sm" type="submit" loading={busy} disabled={!value}>Save</Button>
        </Flex>
      ) : fromStart ? (
        <Text fontSize="xs" color="fg.muted" mt="1">
          Counted from {startedOn}, when you started.{' '}
          <Button size="2xs" variant="plain" color="fuchsia.fg" p="0" h="auto" onClick={() => setEditing(true)}>Change</Button>
        </Text>
      ) : (
        !node.deadline && <Text fontSize="xs" color="fg.muted" mt="1">Your date appears when you mark that step done.</Text>
      )}
    </Box>
  )
}

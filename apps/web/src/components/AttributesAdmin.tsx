'use client'

import { Badge, Button, Dialog, Field, Flex, IconButton, Input, NativeSelect, Portal, Stack, Table, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'

const SaveAttributeMutation = graphql(`
  mutation SaveAttribute($input: JSON!) {
    saveAttribute(input: $input) {
      id
    }
  }
`)

const ArchiveAttributeMutation = graphql(`
  mutation SetAttributeArchived($id: PublicID!, $archived: Boolean!) {
    setAttributeArchived(id: $id, archived: $archived) {
      id
      state
    }
  }
`)

const ReorderAttributesMutation = graphql(`
  mutation ReorderAttributes($ids: [PublicID!]!) {
    reorderAttributes(ids: $ids)
  }
`)

/** An option of a choice attribute, as the page edits it. */
export type AttributeOptionRow = {
  /** Its key, which conditions refer to. */
  key: string
  /** Its name. */
  label: string
  /** How a person says it about themselves. */
  statement?: string | null
  /** For an attribute read at sign-in: the claim value that selects it. */
  idpValue?: string | null
}

/** An attribute as the page lists and edits it. */
export type AttributeRow = {
  /** Its public id. */
  id: string
  /** Its key, which documents refer to. Fixed once made. */
  key: string
  /** Its name. */
  name: string
  /** The question a person is asked. */
  question: string
  /** What the people are called in a sentence. */
  noun: string
  /** `choice` or `number`. */
  kind: string
  /** For a number: the lowest value allowed. */
  min?: number | null
  /** For a number: the highest value allowed. */
  max?: number | null
  /** For a number: the hint in the empty field. */
  placeholder?: string | null
  /** Who gives the value: `self`, `admin` or `idp`. */
  source: string
  /** For `idp`: the sign-in claim the value is read from. */
  idpClaim?: string | null
  /** `active` or `archived`. */
  state: string
  /** Its options, for a choice. */
  options: AttributeOptionRow[]
}

const SOURCES: [string, string][] = [
  ['self', 'The person answers it'],
  ['admin', 'An admin sets it'],
  ['idp', 'Read from sign-in'],
]
const SOURCE_BADGE: Record<string, string> = { self: 'Person', admin: 'Admin', idp: 'Sign-in' }

/** Turns a name into a key that matches the API's rule (lower case, digits and underscores, starting with a letter). */
const keyFrom = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 40)

const blank: AttributeRow = { id: '', key: '', name: '', question: '', noun: '', kind: 'choice', source: 'self', state: 'active', options: [{ key: '', label: '' }, { key: '', label: '' }] }

/**
 * The attribute list, in the order questions are asked, with a dialog to add or change one. The API checks every rule again; the dialog only shows
 * its message, so the two can never disagree.
 */
export function AttributesAdmin({ attributes }: { attributes: AttributeRow[] }) {
  const router = useRouter()
  const [editing, setEditing] = useState<AttributeRow | null>(null)
  const [archive] = useMutation(ArchiveAttributeMutation)
  const [reorder, { loading: moving }] = useMutation(ReorderAttributesMutation)
  const [error, setError] = useState<string | null>(null)

  const move = async (index: number, by: number) => {
    const ids = attributes.map((a) => a.id)
    const [id] = ids.splice(index, 1)
    ids.splice(index + by, 0, id!)
    await reorder({ variables: { ids } }).catch(() => setError('Could not reorder. Try again.'))
    router.refresh()
  }

  return (
    <>
      <Flex justify="flex-end" mb="3">
        <Button onClick={() => setEditing(blank)}>New attribute</Button>
      </Flex>
      {error && <Text role="alert" color="fg.error" fontSize="sm" mb="3">{error}</Text>}
      {attributes.length === 0 ? (
        <Text color="fg.muted">No attributes yet. Every step is for everyone until you add one.</Text>
      ) : (
        <Table.Root size="sm" variant="line">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader>Attribute</Table.ColumnHeader>
              <Table.ColumnHeader>Choices</Table.ColumnHeader>
              <Table.ColumnHeader>Set by</Table.ColumnHeader>
              <Table.ColumnHeader>Order</Table.ColumnHeader>
              <Table.ColumnHeader />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {attributes.map((a, i) => (
              <Table.Row key={a.id} opacity={a.state === 'archived' ? 0.55 : 1}>
                <Table.Cell>
                  <Text fontWeight="medium">{a.name}{a.state === 'archived' && <Text as="span" color="gray.600" fontWeight="normal"> (archived)</Text>}</Text>
                  <Text fontSize="xs" color="gray.600">{a.key}</Text>
                </Table.Cell>
                <Table.Cell>
                  <Text fontSize="sm">{a.kind === 'number' ? `A number${a.min != null || a.max != null ? ` from ${a.min ?? 'any'} to ${a.max ?? 'any'}` : ''}` : a.options.map((o) => o.label).join(', ')}</Text>
                </Table.Cell>
                <Table.Cell>
                  <Badge size="sm" variant="outline" title={a.source === 'idp' ? `Claim ${a.idpClaim}` : undefined}>{SOURCE_BADGE[a.source] ?? a.source}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <Flex gap="1">
                    <IconButton size="xs" variant="ghost" aria-label={`Move ${a.name} up`} disabled={i === 0 || moving} onClick={() => move(i, -1)}>↑</IconButton>
                    <IconButton size="xs" variant="ghost" aria-label={`Move ${a.name} down`} disabled={i === attributes.length - 1 || moving} onClick={() => move(i, 1)}>↓</IconButton>
                  </Flex>
                </Table.Cell>
                <Table.Cell textAlign="end">
                  <Flex gap="2" justify="flex-end">
                    <Button size="xs" variant="outline" onClick={() => setEditing(a)}>Edit</Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={async () => {
                        await archive({ variables: { id: a.id, archived: a.state !== 'archived' } }).catch(() => setError('Could not change that. Try again.'))
                        router.refresh()
                      }}
                    >
                      {a.state === 'archived' ? 'Restore' : 'Archive'}
                    </Button>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      )}
      {editing && (
        <AttributeDialog
          initial={editing}
          onClose={(saved) => {
            setEditing(null)
            if (saved) router.refresh()
          }}
        />
      )}
    </>
  )
}

/** A choice while it is being edited. A saved choice keeps its key (people's answers point at it); a new one takes its key from its label until the key is typed. */
type DraftOption = AttributeOptionRow & { saved: boolean; keyTyped: boolean }
type Draft = Omit<AttributeRow, 'options'> & { options: DraftOption[] }

function AttributeDialog({ initial, onClose }: { initial: AttributeRow; onClose: (saved: boolean) => void }) {
  const isNew = !initial.id
  const [a, setA] = useState<Draft>({ ...initial, options: initial.options.map((o) => ({ ...o, saved: !isNew, keyTyped: !isNew })) })
  const [keyTouched, setKeyTouched] = useState(!isNew)
  const [save, { loading }] = useMutation(SaveAttributeMutation)
  const [error, setError] = useState<string | null>(null)
  const set = (change: Partial<Draft>) => setA((prev) => ({ ...prev, ...change }))
  const setOption = (i: number, change: Partial<DraftOption>) =>
    set({ options: a.options.map((o, j) => (j === i ? { ...o, ...change, ...(change.label !== undefined && !o.keyTyped ? { key: keyFrom(change.label) } : {}) } : o)) })
  const newOption = (): DraftOption => ({ key: '', label: '', saved: false, keyTyped: false })
  const num = (v: string) => (v.trim() === '' ? null : Number(v))

  return (
    <Dialog.Root open onOpenChange={(e) => !e.open && onClose(false)} size="lg">
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content
            as="form"
            onSubmit={async (e: React.FormEvent) => {
              e.preventDefault()
              setError(null)
              const input = {
                key: a.key,
                name: a.name,
                question: a.question,
                noun: a.noun,
                kind: a.kind,
                min: a.kind === 'number' ? (a.min ?? null) : null,
                max: a.kind === 'number' ? (a.max ?? null) : null,
                placeholder: a.kind === 'number' ? a.placeholder || null : null,
                source: a.source,
                idpClaim: a.source === 'idp' ? a.idpClaim || null : null,
                options: a.kind === 'choice' ? a.options.map((o) => ({ key: o.key, label: o.label, statement: o.statement || null, idpValue: a.source === 'idp' ? o.idpValue || null : null })) : [],
              }
              const result = await save({ variables: { input } }).catch((err: Error) => ({ error: err }))
              if ('error' in result && result.error) setError(result.error.message)
              else onClose(true)
            }}
          >
            <Dialog.Header>
              <Dialog.Title>{isNew ? 'New attribute' : `Edit ${initial.name}`}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="4">
                <Flex gap="3">
                  <Field.Root required flex="1">
                    <Field.Label>Name</Field.Label>
                    <Input value={a.name} maxLength={60} onChange={(e) => set({ name: e.target.value, ...(keyTouched ? {} : { key: keyFrom(e.target.value) }) })} placeholder="Residency" />
                  </Field.Root>
                  <Field.Root required flex="1" disabled={!isNew}>
                    <Field.Label>Key</Field.Label>
                    <Input value={a.key} maxLength={40} onChange={(e) => { setKeyTouched(true); set({ key: e.target.value }) }} placeholder="residency" fontFamily="mono" />
                    <Field.HelperText>{isNew ? 'Roadmaps refer to this; it cannot change later.' : 'Cannot change.'}</Field.HelperText>
                  </Field.Root>
                </Flex>
                <Field.Root required>
                  <Field.Label>Question</Field.Label>
                  <Input value={a.question} maxLength={200} onChange={(e) => set({ question: e.target.value })} placeholder="Are you a domestic or an international student?" />
                </Field.Root>
                <Field.Root required>
                  <Field.Label>What the people are called</Field.Label>
                  <Input value={a.noun} maxLength={60} onChange={(e) => set({ noun: e.target.value })} placeholder="students" />
                  <Field.HelperText>Used in labels such as “International students”, or “High school GPA below 3.0” for a number.</Field.HelperText>
                </Field.Root>
                <Flex gap="3">
                  <Field.Root flex="1" disabled={!isNew}>
                    <Field.Label>Answer</Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field value={a.kind} onChange={(e) => set({ kind: e.target.value })}>
                        <option value="choice">One of some choices</option>
                        <option value="number">A number</option>
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                  </Field.Root>
                  <Field.Root flex="1">
                    <Field.Label>Set by</Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field value={a.source} onChange={(e) => set({ source: e.target.value })}>
                        {SOURCES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                    {!isNew && a.source !== initial.source && <Field.HelperText color="fg.warning">Changing this clears everyone’s current values.</Field.HelperText>}
                  </Field.Root>
                </Flex>
                {a.source === 'idp' && (
                  <Field.Root required>
                    <Field.Label>Sign-in claim</Field.Label>
                    <Input value={a.idpClaim ?? ''} maxLength={100} onChange={(e) => set({ idpClaim: e.target.value })} placeholder="groups" fontFamily="mono" />
                    <Field.HelperText>The claim in the identity provider's token, such as groups or department. A dotted name reads inside an object.</Field.HelperText>
                  </Field.Root>
                )}
                {a.kind === 'number' ? (
                  <Flex gap="3">
                    <Field.Root flex="1">
                      <Field.Label>Lowest</Field.Label>
                      <Input type="number" step="any" value={a.min ?? ''} onChange={(e) => set({ min: num(e.target.value) })} />
                    </Field.Root>
                    <Field.Root flex="1">
                      <Field.Label>Highest</Field.Label>
                      <Input type="number" step="any" value={a.max ?? ''} onChange={(e) => set({ max: num(e.target.value) })} />
                    </Field.Root>
                    <Field.Root flex="1">
                      <Field.Label>Hint</Field.Label>
                      <Input value={a.placeholder ?? ''} maxLength={40} onChange={(e) => set({ placeholder: e.target.value })} placeholder="e.g. 3.4" />
                    </Field.Root>
                  </Flex>
                ) : (
                  <Stack gap="2">
                    <Text fontWeight="medium" fontSize="sm">Choices</Text>
                    {a.options.map((o, i) => (
                      <Flex key={i} gap="2" align="center">
                        <Input size="sm" flex="2" aria-label={`Choice ${i + 1} label`} value={o.label} maxLength={60} onChange={(e) => setOption(i, { label: e.target.value })} placeholder="International" />
                        <Input size="sm" flex="1" aria-label={`Choice ${i + 1} key`} value={o.key} maxLength={40} fontFamily="mono" disabled={o.saved} title={o.saved ? 'Cannot change: answers refer to it' : undefined} onChange={(e) => setOption(i, { key: e.target.value, keyTyped: true })} placeholder="international" />
                        <Input size="sm" flex="2" aria-label={`Choice ${i + 1} statement`} value={o.statement ?? ''} maxLength={120} onChange={(e) => setOption(i, { statement: e.target.value })} placeholder="I am an international student" />
                        {a.source === 'idp' && <Input size="sm" flex="1" aria-label={`Choice ${i + 1} claim value`} value={o.idpValue ?? ''} maxLength={200} fontFamily="mono" onChange={(e) => setOption(i, { idpValue: e.target.value })} placeholder="claim value" />}
                        <IconButton size="xs" variant="ghost" aria-label={`Remove choice ${i + 1}`} disabled={a.options.length <= 2} onClick={() => set({ options: a.options.filter((_, j) => j !== i) })}>✕</IconButton>
                      </Flex>
                    ))}
                    <Flex justify="space-between" align="center">
                      <Button size="xs" variant="outline" disabled={a.options.length >= 50} onClick={() => set({ options: [...a.options, newOption()] })}>Add a choice</Button>
                      {!isNew && <Text fontSize="xs" color="fg.muted">Removing a choice clears it for everyone who had it.</Text>}
                    </Flex>
                  </Stack>
                )}
                {error && <Text role="alert" color="fg.error" fontSize="sm">{error}</Text>}
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" onClick={() => onClose(false)}>Cancel</Button>
              <Button type="submit" loading={loading}>Save</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

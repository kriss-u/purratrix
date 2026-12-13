'use client'

import { useMutation } from '@apollo/client/react'
import { Box, Button, Dialog, Field, Flex, Heading, HStack, Input, NativeSelect, Portal, Stack, Table, Text, Textarea } from '@chakra-ui/react'
import { NODE_GROUPS, type NodeSpec, type Registry } from '@purratrix/graph-core'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'
import { EditIcon } from './editor/icons'
import { PaletteSwatch } from './editor/PaletteSwatch'
import { groupedStepTypes, Swatch } from './Legend'

const SaveNodeTypeMutation = graphql(`
  mutation SaveNodeType($key: String!, $name: String!, $meaning: String!, $group: String!, $order: Int, $fill: String!, $border: String!, $borderWidth: Float!) {
    saveNodeType(key: $key, name: $name, meaning: $meaning, group: $group, order: $order, fill: $fill, border: $border, borderWidth: $borderWidth) {
      key
    }
  }
`)

const HEX = /^#[0-9A-Fa-f]{6}$/

type Draft = { spec: NodeSpec; name: string; meaning: string; group: string; order: string; fill: string; border: string; borderWidth: string }

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

/**
 * Every node type, in the groups the legend shows them in, with its drawing, name and what it means to a reader. Editing one changes it on every roadmap at once,
 * since roadmaps only store the type's key. The key, shape and icon are fixed here: steps and the editor rely on them.
 */
export function NodeTypesAdmin({ registry }: { registry: Registry }) {
  const router = useRouter()
  const [save, saving] = useMutation(SaveNodeTypeMutation)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)

  const sections = groupedStepTypes(registry)

  const open = (spec: NodeSpec) => {
    setError(null)
    setDraft({ spec, name: spec.name, meaning: spec.meaning, group: spec.group ?? NODE_GROUPS[0].key, order: String(spec.order ?? 0), fill: spec.fill, border: spec.border, borderWidth: String(spec.borderWidth) })
  }

  const submit = async () => {
    if (!draft) return
    setError(null)
    try {
      await save({
        variables: {
          key: draft.spec.key,
          name: draft.name,
          meaning: draft.meaning,
          group: draft.group,
          order: Number(draft.order),
          fill: draft.fill,
          border: draft.border,
          borderWidth: Number(draft.borderWidth),
        },
      })
      setDraft(null)
      router.refresh()
    } catch (e) {
      setError(messageOf(e))
    }
  }

  return (
    <Stack gap="8">
      {sections.map((section) => (
        <Box key={section.key}>
          <Heading as="h2" fontSize="lg" fontWeight="semibold" mb="3">{section.name}</Heading>
          <Box borderWidth="1px" borderColor="gray.100" borderRadius="xl" boxShadow="md" overflowX="auto">
            <Table.Root size="md">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeader pl="6" w="110px">Looks like</Table.ColumnHeader>
                  <Table.ColumnHeader>Name and what it means</Table.ColumnHeader>
                  <Table.ColumnHeader w="120px">Border</Table.ColumnHeader>
                  <Table.ColumnHeader w="100px" />
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {section.types.map((spec) => (
                  <Table.Row key={spec.key}>
                    <Table.Cell pl="6"><PaletteSwatch spec={spec} /></Table.Cell>
                    <Table.Cell>
                      <Text fontWeight="semibold">{spec.name}</Text>
                      <Text fontSize="sm" color="gray.700">{spec.meaning}</Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text fontSize="sm">{spec.borderWidth}px</Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Button size="sm" variant="outline" onClick={() => open(spec)}><EditIcon />Edit</Button>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </Box>
        </Box>
      ))}
      <NodeTypeDialog draft={draft} setDraft={setDraft} error={error} saving={saving.loading} onSubmit={() => void submit()} />
    </Stack>
  )
}

/** A colour picker with the hex code beside it, so a colour can be picked by eye or pasted exactly. */
function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field.Root invalid={!HEX.test(value)}>
      <Field.Label>{label}</Field.Label>
      <HStack gap="2">
        <Input type="color" w="44px" h="40px" p="1" value={HEX.test(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value.toUpperCase())} borderColor="gray.400" aria-label={`${label} picker`} />
        <Input w="110px" value={value} maxLength={7} onChange={(e) => onChange(e.target.value)} borderColor="gray.400" fontFamily="mono" />
      </HStack>
      <Field.ErrorText>Use a colour like #FDE047</Field.ErrorText>
    </Field.Root>
  )
}

/** The dialog for changing a node type, with a drawing that updates as the fields change. */
function NodeTypeDialog({ draft, setDraft, error, saving, onSubmit }: { draft: Draft | null; setDraft: (d: Draft | null) => void; error: string | null; saving: boolean; onSubmit: () => void }) {
  const noFill = draft?.spec.fill === 'transparent'
  const width = Number(draft?.borderWidth)
  const widthOk = width >= 0.5 && width <= 4
  const order = Number(draft?.order)
  const orderOk = Number.isInteger(order) && order >= 0 && order <= 99
  const valid = !!draft && !!draft.name.trim() && !!draft.meaning.trim() && (noFill || HEX.test(draft.fill)) && HEX.test(draft.border) && widthOk && orderOk
  // The preview only uses values that are valid, so a half-typed colour does not break the drawing.
  const preview: NodeSpec | null = draft
    ? { ...draft.spec, name: draft.name || draft.spec.name, fill: noFill || HEX.test(draft.fill) ? draft.fill : draft.spec.fill, border: HEX.test(draft.border) ? draft.border : draft.spec.border, borderWidth: widthOk ? width : draft.spec.borderWidth }
    : null
  return (
    <Dialog.Root open={draft !== null} onOpenChange={(e) => !e.open && setDraft(null)} size="lg">
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content
            as="form"
            onSubmit={(e: React.FormEvent) => {
              e.preventDefault()
              if (valid) onSubmit()
            }}
          >
            <Dialog.Header>
              <Dialog.Title>Edit the node type</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              {draft && preview && (
                <Stack gap="4">
                  <Flex justify="center" align="center" minH="96px" bg="gray.50" borderRadius="lg" p="4" aria-label="Preview">
                    <Swatch spec={preview} size={{ w: 200, h: 56 }} label={preview.name} fontSize={14} />
                  </Flex>
                  <Field.Root required>
                    <Field.Label>Name</Field.Label>
                    <Input value={draft.name} maxLength={40} onChange={(e) => setDraft({ ...draft, name: e.target.value })} borderColor="gray.400" />
                    <Field.HelperText fontSize="xs">Shown in the legend and in the editor&apos;s list of node types.</Field.HelperText>
                  </Field.Root>
                  <Field.Root required>
                    <Field.Label>What it means</Field.Label>
                    <Textarea value={draft.meaning} maxLength={200} rows={2} onChange={(e) => setDraft({ ...draft, meaning: e.target.value })} borderColor="gray.400" />
                    <Field.HelperText fontSize="xs">One plain sentence for a student reading the legend. Say what they do with it, not how it is drawn.</Field.HelperText>
                  </Field.Root>
                  <HStack gap="4" align="flex-start">
                      <Field.Root flex="1">
                        <Field.Label>Legend group</Field.Label>
                        <NativeSelect.Root>
                          <NativeSelect.Field value={draft.group} onChange={(e) => setDraft({ ...draft, group: e.target.value })} borderColor="gray.400">
                            {NODE_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
                          </NativeSelect.Field>
                          <NativeSelect.Indicator />
                        </NativeSelect.Root>
                      </Field.Root>
                      <Field.Root w="140px" invalid={!orderOk}>
                        <Field.Label>Position</Field.Label>
                        <Input type="number" min={0} max={99} value={draft.order} onChange={(e) => setDraft({ ...draft, order: e.target.value })} borderColor="gray.400" />
                        <Field.HelperText fontSize="xs">Lower comes first.</Field.HelperText>
                      </Field.Root>
                    </HStack>
                  <HStack gap="4" align="flex-start" wrap="wrap">
                    {noFill ? (
                      <Field.Root w="auto">
                        <Field.Label>Fill</Field.Label>
                        <Text fontSize="sm" color="gray.700" pt="2">None. The map shows through.</Text>
                      </Field.Root>
                    ) : (
                      <Box w="auto"><ColorField label="Fill" value={draft.fill} onChange={(fill) => setDraft({ ...draft, fill })} /></Box>
                    )}
                    <Box w="auto"><ColorField label="Border colour" value={draft.border} onChange={(border) => setDraft({ ...draft, border })} /></Box>
                    <Field.Root w="140px" invalid={!widthOk}>
                      <Field.Label>Border width</Field.Label>
                      <Input type="number" step={0.5} min={0.5} max={4} value={draft.borderWidth} onChange={(e) => setDraft({ ...draft, borderWidth: e.target.value })} borderColor="gray.400" />
                      <Field.HelperText fontSize="xs">0.5 to 4. Most steps use 2.</Field.HelperText>
                    </Field.Root>
                  </HStack>
                  <Text fontSize="xs" color="gray.600">Changes show on every roadmap straight away. The shape and icon stay as they are.</Text>
                  {error && <Text role="alert" color="fg.error" fontSize="sm">{error}</Text>}
                </Stack>
              )}
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" type="button" onClick={() => setDraft(null)}>Cancel</Button>
              <Button type="submit" loading={saving} disabled={!valid}>Save</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

import { Button, Dialog, Field, Input, Portal, Stack, Text } from '@chakra-ui/react'
import { keyFrom } from './format'
import type { LevelDraft } from './types'

type Props = {
  draft: LevelDraft | null
  setDraft: (d: LevelDraft | null) => void
  error: string | null
  saving: boolean
  onSubmit: () => void
}

/** The dialog for adding a degree level or renaming one. */
export function LevelDialog({ draft, setDraft, error, saving, onSubmit }: Props) {
  return (
    <Dialog.Root open={draft !== null} onOpenChange={(e) => !e.open && setDraft(null)}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content
            as="form"
            onSubmit={(e: React.FormEvent) => {
              e.preventDefault()
              onSubmit()
            }}
          >
            <Dialog.Header>
              <Dialog.Title>{draft?.isNew ? 'Add a degree level' : 'Edit the degree level'}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              {draft && (
                <Stack gap="3">
                  <Field.Root required>
                    <Field.Label>Name</Field.Label>
                    <Input
                      value={draft.name}
                      placeholder="Master's"
                      onChange={(e) => setDraft({ ...draft, name: e.target.value, key: draft.isNew ? keyFrom(e.target.value) : draft.key })}
                      borderColor="gray.400"
                    />
                    <Field.HelperText fontSize="xs">
                      {draft.isNew
                        ? draft.key ? `Saved as “${draft.key}”. It cannot be changed later. Its deadlines start empty.` : 'Shown when creating a roadmap.'
                        : 'Roadmaps of this level show the new name once their term is next saved.'}
                    </Field.HelperText>
                  </Field.Root>
                  <Field.Root>
                    <Field.Label>Abbreviation</Field.Label>
                    <Input value={draft.abbreviation} maxLength={12} placeholder="MS" onChange={(e) => setDraft({ ...draft, abbreviation: e.target.value })} borderColor="gray.400" />
                    <Field.HelperText fontSize="xs">Optional. A short form such as BS, MS or PhD, for tables and filters with little room.</Field.HelperText>
                  </Field.Root>
                  {error && <Text role="alert" color="fg.error" fontSize="sm">{error}</Text>}
                </Stack>
              )}
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" type="button" onClick={() => setDraft(null)}>Cancel</Button>
              <Button type="submit" loading={saving} disabled={!draft?.name.trim() || !draft?.key}>Save</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

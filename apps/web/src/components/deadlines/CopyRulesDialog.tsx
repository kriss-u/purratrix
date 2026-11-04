import { Button, Dialog, Field, NativeSelect, Portal, Stack, Text } from '@chakra-ui/react'
import type { DeadlineTypeRow, LevelRow } from './types'

type Props = {
  draft: { type: DeadlineTypeRow; toLevel: string } | null
  setDraft: (d: { type: DeadlineTypeRow; toLevel: string } | null) => void
  level: LevelRow | undefined
  targets: (t: DeadlineTypeRow) => LevelRow[]
  error: string | null
  copying: boolean
  onSubmit: () => void
}

/** The dialog for copying a deadline's rules to another degree level that has none for it. */
export function CopyRulesDialog({ draft, setDraft, level, targets, error, copying, onSubmit }: Props) {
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
              <Dialog.Title>Copy {draft?.type.name} to another level</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              {draft && (
                <Stack gap="3">
                  <Field.Root required>
                    <Field.Label>Copy the {level?.name} rules to</Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field value={draft.toLevel} onChange={(e) => setDraft({ ...draft, toLevel: e.target.value })} borderColor="gray.400">
                        {targets(draft.type).map((l) => (
                          <option key={l.key} value={l.key}>{l.name}</option>
                        ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                    <Field.HelperText fontSize="xs">Only levels with no rules for this deadline are listed. Adjust the dates for the new level afterwards with Edit.</Field.HelperText>
                  </Field.Root>
                  {error && <Text role="alert" color="fg.error" fontSize="sm">{error}</Text>}
                </Stack>
              )}
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" type="button" onClick={() => setDraft(null)}>Cancel</Button>
              <Button type="submit" loading={copying}>Copy rules</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

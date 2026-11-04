import { Button, Dialog, Portal, Stack, Text } from '@chakra-ui/react'

/** Asks before the draft is thrown away. */
export function DiscardDraftDialog({ open, discarding, onClose, onDiscard }: { open: boolean; discarding: boolean; onClose: () => void; onDiscard: () => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={(e) => !e.open && !discarding && onClose()} role="alertdialog">
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Discard this draft?</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Text>
                Everything you changed since the last publish is thrown away, and the draft goes back to the version readers see now. This cannot be undone.
              </Text>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" onClick={onClose} disabled={discarding}>Keep editing</Button>
              <Button colorPalette="red" loading={discarding} onClick={onDiscard}>Discard draft</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

/** Asks before publishing with steps that are not connected to the route. `titles` are the names of those steps. */
export function PublishHeldBackDialog({ open, titles, onClose, onPublish }: { open: boolean; titles: string[]; onClose: () => void; onPublish: () => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={(e) => !e.open && onClose()} role="alertdialog">
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Publish with steps that are not on the route?</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Text mb="3">These steps are not connected to the route. Readers will not see them.</Text>
              <Stack gap="1" as="ul" pl="5">
                {titles.map((title, i) => (
                  <li key={i}>{title}</li>
                ))}
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" onClick={onClose}>Keep editing</Button>
              <Button onClick={onPublish}>Publish anyway</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

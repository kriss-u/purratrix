'use client'

import { Box, Button, Dialog, Flex, Portal, Stack, Text } from '@chakra-ui/react'
import { SHORTCUTS, combosOf, comboParts, type Scope } from '@/lib/shortcuts'

type Mode = Scope

/** The shortcuts that work in this mode, grouped in the order the table lists them. */
function sections(mode: Mode, isMac: boolean): { title: string; rows: { id: string; keys: string[][]; does: string }[] }[] {
  const groups = new Map<string, { id: string; keys: string[][]; does: string }[]>()
  for (const s of SHORTCUTS.filter((x) => x.scopes.includes(mode))) {
    const rows = groups.get(s.group) ?? []
    rows.push({ id: s.id, keys: combosOf(s, isMac).map((c) => comboParts(c, isMac)), does: s.label })
    groups.set(s.group, rows)
  }
  return [...groups].map(([title, rows]) => ({ title, rows }))
}

function Key({ children }: { children: string }) {
  return (
    <Box as="kbd" display="inline-flex" alignItems="center" justifyContent="center" minW="6" h="6" px="1.5" fontSize="xs" fontFamily="inherit" fontWeight="semibold" bg="bg.muted" borderWidth="1px" borderColor="border.muted" borderBottomWidth="2px" borderRadius="sm">
      {children}
    </Box>
  )
}

/**
 * A list of the keyboard shortcuts: the editor's, or the ones for reading a map (`mode`). `isMac` picks the ⌘ and ⌥ names instead of Ctrl and Alt.
 * `container` is where the dialog is drawn, for when the page is in full screen.
 */
export function ShortcutsDialog({ open, onClose, isMac, mode, container }: { open: boolean; onClose: () => void; isMac: boolean; mode: Mode; container?: React.RefObject<HTMLElement | null> }) {
  const groups = sections(mode, isMac)
  return (
    <Dialog.Root open={open} onOpenChange={(e) => !e.open && onClose()} size="lg" scrollBehavior="inside">
      <Portal container={container}>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Keyboard shortcuts</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="6">
                {groups.map((g) => (
                  <Box key={g.title} as="section">
                    <Text fontSize="sm" fontWeight="semibold" mb="2">{g.title}</Text>
                    <Stack gap="2">
                      {g.rows.map((r) => (
                        <Flex key={r.id} justify="space-between" align="center" gap="4">
                          <Text fontSize="sm" color="fg.muted">{r.does}</Text>
                          <Flex align="center" gap="1.5" flexShrink={0} wrap="wrap" justify="flex-end">
                            {r.keys.map((combo, i) => (
                              <Flex key={i} align="center" gap="1">
                                {i > 0 && <Text fontSize="xs" color="fg.muted">or</Text>}
                                {combo.map((k) => <Key key={k}>{k}</Key>)}
                              </Flex>
                            ))}
                          </Flex>
                        </Flex>
                      ))}
                    </Stack>
                  </Box>
                ))}
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button onClick={onClose}>Close</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

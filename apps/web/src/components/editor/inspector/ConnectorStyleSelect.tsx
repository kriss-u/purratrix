import { Box, Button, Field, Flex, Menu, Portal, Text } from '@chakra-ui/react'
import type { ConnectorSpec } from '@purratrix/graph-core'

/** A short sample of a connector style: a line in its colour, thickness and dash pattern. */
function ConnectorSample({ spec }: { spec: ConnectorSpec }) {
  return (
    <svg width="56" height="12" viewBox="0 0 56 12" aria-hidden style={{ display: 'block', flexShrink: 0 }}>
      <line x1="3" y1="6" x2="53" y2="6" stroke={spec.color} strokeWidth={Math.min(Math.max(spec.width, 1), 6)} strokeDasharray={spec.dash ?? undefined} strokeLinecap="round" />
    </svg>
  )
}

/** A custom dropdown for choosing a connector style, showing a sample of each style beside its name. */
export function ConnectorStyleSelect({ value, onChange, connectors }: { value: string; onChange: (key: string) => void; connectors: ConnectorSpec[] }) {
  const current = connectors.find((c) => c.key === value) ?? connectors[0]
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">Style</Field.Label>
      <Menu.Root positioning={{ placement: 'bottom-start', sameWidth: true }} onSelect={(d) => onChange(d.value)}>
        <Menu.Trigger asChild>
          <Button variant="outline" w="full" justifyContent="space-between" fontWeight="normal">
            <Flex align="center" gap="3" minW="0">
              {current && <ConnectorSample spec={current} />}
              <Text truncate>{current?.name ?? value}</Text>
            </Flex>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden style={{ flexShrink: 0 }}><path d="M3.5 6 L8 10.5 L12.5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Button>
        </Menu.Trigger>
        <Portal>
          <Menu.Positioner>
            <Menu.Content>
              {connectors.map((c) => (
                <Menu.Item key={c.key} value={c.key} fontWeight={c.key === value ? 'semibold' : 'normal'}>
                  <ConnectorSample spec={c} />
                  <Text flex="1">{c.name}</Text>
                  {c.key === value && <Box as="span" aria-hidden>✓</Box>}
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Positioner>
        </Portal>
      </Menu.Root>
    </Field.Root>
  )
}

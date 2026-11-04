'use client'

import { Box, Field, Flex, Menu, Portal } from '@chakra-ui/react'
import { renderNode, type CompiledNode, type NodeSpec } from '@ecm/graph-core'

const W = 180
const H = 44
const PAD = 3

/**
 * A node type drawn by the same renderer as the map, with the type's name as its text, so the shape, colours, border,
 * icon and font are exactly what the step will look like.
 */
function NodeSample({ spec }: { spec: NodeSpec }) {
  const node: CompiledNode = { id: `type-${spec.key}`, typeKey: spec.key, x: PAD, y: PAD, w: W - PAD * 2, h: H - PAD * 2, title: spec.name, details: '', links: [], requirement: 'required' }
  const markup = renderNode(node, spec).replace(' tabindex="0"', '').replace('role="button"', 'role="img"')
  return <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden style={{ display: 'block', flexShrink: 0, pointerEvents: 'none' }} dangerouslySetInnerHTML={{ __html: markup }} />
}

/**
 * A custom dropdown for choosing a step type. Each choice is drawn the way a step of that type looks on the map.
 */
export function NodeTypeSelect({ label, value, specs, onChange }: { label: string; value: string; specs: NodeSpec[]; onChange: (key: string) => void }) {
  const current = specs.find((s) => s.key === value) ?? specs[0]
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">{label}</Field.Label>
      <Menu.Root positioning={{ placement: 'bottom-start', sameWidth: true }} onSelect={(d) => onChange(d.value)}>
        <Menu.Trigger asChild>
          <Box as="button" display="flex" alignItems="center" justifyContent="space-between" w="full" py="1.5" px="2" borderWidth="1px" borderRadius="md" bg="bg" cursor="pointer" _hover={{ bg: 'bg.muted' }}>
            {current && <NodeSample spec={current} />}
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden style={{ flexShrink: 0 }}><path d="M3.5 6 L8 10.5 L12.5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Box>
        </Menu.Trigger>
        <Portal>
          <Menu.Positioner>
            <Menu.Content maxH="96" overflowY="auto">
              {specs.map((s) => (
                <Menu.Item key={s.key} value={s.key} py="1" bg={s.key === value ? 'bg.muted' : undefined}>
                  <Flex flex="1" align="center" justify="space-between" gap="2">
                    <NodeSample spec={s} />
                    {s.key === value && <Box as="span" aria-hidden>✓</Box>}
                  </Flex>
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Positioner>
        </Portal>
      </Menu.Root>
    </Field.Root>
  )
}

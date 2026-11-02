'use client'

import { Badge, Box, CloseButton, Drawer, Link, Portal, Stack, Text } from '@chakra-ui/react'
import { renderRoadmapSvg, type CompiledGraph, type CompiledNode, type Registry } from '@ecm/graph-core'
import { useMemo, useState } from 'react'

/**
 * Shows the roadmap SVG and opens a drawer with step details when a node is clicked or activated by keyboard.
 */
export function RoadmapViewer({ graph, registry }: { graph: CompiledGraph; registry: Registry }) {
  const [selected, setSelected] = useState<CompiledNode | null>(null)
  const svg = useMemo(() => renderRoadmapSvg(graph, registry), [graph, registry])
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph])

  /**
   * Finds the node under an event target and selects it. Group containers without details are ignored.
   */
  function pick(target: EventTarget | null) {
    const el = (target as Element | null)?.closest('[data-node-id]')
    const node = el ? byId.get(el.getAttribute('data-node-id') ?? '') : undefined
    if (node && registry.nodes[node.typeKey]?.shape !== 'group') setSelected(node)
  }

  return (
    <>
      <Box
        overflowX="auto"
        onClick={(e) => pick(e.target)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') pick(e.target)
        }}
        css={{ '& svg': { width: '100%', height: 'auto', maxWidth: `${graph.width}px`, display: 'block', margin: '0 auto' }, '& .rm-node': { cursor: 'pointer', outline: 'none' }, '& .rm-node:focus-visible rect': { stroke: '#2563EB', strokeWidth: 3 } }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <Drawer.Root open={!!selected} onOpenChange={(e) => !e.open && setSelected(null)} placement="end" size="md">
        <Portal>
          <Drawer.Backdrop />
          <Drawer.Positioner>
            <Drawer.Content>
              <Drawer.Header>
                <Drawer.Title fontSize="xl">{selected?.title}</Drawer.Title>
              </Drawer.Header>
              <Drawer.Body>
                {selected && (
                  <Stack gap="5">
                    <Box display="flex" gap="2" flexWrap="wrap">
                      <Badge variant="outline" colorPalette="gray">
                        {selected.requirement === 'required' ? 'Required' : 'Some applicants only'}
                      </Badge>
                      {selected.deadline && <Badge bg="black" color="white">Deadline {selected.deadline.label}</Badge>}
                    </Box>
                    {selected.conditionText && <Text fontWeight="medium">{selected.conditionText}</Text>}
                    {selected.why && (
                      <Box>
                        <Text fontWeight="semibold" mb="1">Why it matters</Text>
                        <Text color="gray.700">{selected.why}</Text>
                      </Box>
                    )}
                    {selected.links.length > 0 && (
                      <Box>
                        <Text fontWeight="semibold" mb="1">Official links</Text>
                        <Stack gap="1">
                          {selected.links.map((l) => (
                            <Link key={l.url} href={l.url} target="_blank" rel="noreferrer" textDecoration="underline">
                              {l.label}
                            </Link>
                          ))}
                        </Stack>
                      </Box>
                    )}
                    {selected.checkedOn && <Text fontSize="sm" color="gray.600">Last checked {selected.checkedOn}</Text>}
                  </Stack>
                )}
              </Drawer.Body>
              <Drawer.CloseTrigger asChild>
                <CloseButton size="sm" position="absolute" top="3" insetEnd="3" aria-label="Close" />
              </Drawer.CloseTrigger>
            </Drawer.Content>
          </Drawer.Positioner>
        </Portal>
      </Drawer.Root>
    </>
  )
}

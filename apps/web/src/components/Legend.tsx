import { Box, Grid, Text } from '@chakra-ui/react'
import { conditionPill, deadlineChip, MARKER_SPECS, renderNode, wrapText, type CompiledNode, type NodeSpec, type Registry } from '@ecm/graph-core'

const SWATCH_W = 68
const SWATCH_H = 22
// Every legend swatch draws its node at this one natural size, so all rows have the same shape and height.
const NATURAL = { w: 150, h: 44 }

/**
 * Draws a node type the way the graph draws it, using the graph's own drawing code and the backend registry spec.
 * By default it is a small legend swatch scaled to fit 68 by 22. Pass `size` to draw it at that real size instead,
 * with `label` as its text (the palette does this, so the node carries its own name).
 * Condition and deadline are drawn the way the graph draws them: as small pills on a step.
 */
export function Swatch({ spec, size, label, fontSize }: { spec: NodeSpec; size?: { w: number; h: number }; label?: string; fontSize?: number }) {
  let vb: [number, number, number, number]
  let markup: string
  if (!size && spec.key === 'condition') {
    // In the legend these are drawn the way the graph draws them: as small pills on a step.
    const pill = conditionPill(label ?? 'If…', 200)
    vb = [-3, -3, pill.w + 6, pill.h + 6]
    markup = pill.markup
  } else if (!size && spec.key === 'deadline') {
    const chip = deadlineChip(label ?? 'Dec 1')
    vb = [-3, -3, chip.w + 6, chip.h + 6]
    markup = chip.markup
  } else {
    const w = size?.w ?? NATURAL.w
    const h = size?.h ?? NATURAL.h
    const node: CompiledNode = { id: `swatch-${spec.key}`, typeKey: spec.key, x: 0, y: 0, w, h, title: label ?? spec.name, why: '', links: [], requirement: 'required' }
    vb = [-3, -3, w + 6, h + 6]
    markup = renderNode(node, spec, fontSize ? { fontSize } : undefined)
    // The graph draws no title on a group, so when it is shown on its own (the palette) name it explicitly.
    if (size && spec.shape === 'group') {
      const fs = fontSize ?? 14
      const lines = wrapText(label ?? spec.name, w - 28, fs, 600)
      lines.forEach((line, i) => {
        markup += `<text x="${w / 2}" y="${h / 2 + (i - (lines.length - 1) / 2) * fs * 1.4 + fs * 0.36}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="#52525b">${line}</text>`
      })
    }
  }
  return (
    <svg
      width={size ? vb[2] : SWATCH_W}
      height={size ? vb[3] : SWATCH_H}
      viewBox={vb.join(' ')}
      fontFamily="var(--font-plex), system-ui, sans-serif"
      aria-hidden
      style={{ overflow: 'visible', display: 'block' }}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  )
}

/**
 * The roadmap legend. It is derived from the site-wide registry, so every roadmap shows the same one.
 */
export function Legend({ registry }: { registry: Registry }) {
  const ORDER = ['start', 'end', 'key_step', 'sub_step', 'optional', 'anytime', 'recommended', 'alternative', 'condition', 'deadline', 'callout', 'milestone', 'subroadmap_group']
  // Containers that only hold other steps are not worth a legend row.
  const SKIP = new Set(['group_box'])
  const known = ORDER.map((k) => registry.nodes[k] ?? MARKER_SPECS[k as 'start' | 'end']).filter((n): n is NodeSpec => !!n)
  // Fallback: any other node type an editor adds to the registry still gets a row, instead of silently missing.
  const extra = Object.values(registry.nodes).filter((n) => !ORDER.includes(n.key) && !SKIP.has(n.key))
  const items = [...known, ...extra]
  return (
    <Box bg="white" borderRadius="lg" p="5" aria-label="Legend" role="group">
      <Text fontWeight="semibold" mb="3">
        Legend
      </Text>
      {items.length === 0 && (
        <Text fontSize="sm" color="fg.muted">
          The legend is not available right now.
        </Text>
      )}
      <Grid templateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }} templateRows={{ md: 'repeat(5, auto)' }} gridAutoFlow={{ md: 'column' }} gap="3" columnGap="6">
        {items.map((spec) => (
          <Box key={spec.key} display="flex" alignItems="center" gap="3" fontSize="sm" minH="22px">
            <Swatch spec={spec} />
            <Text>{spec.meaning || spec.name}</Text>
          </Box>
        ))}
        <Box display="flex" alignItems="center" gap="3" fontSize="sm">
          <Box w="68px" display="flex" justifyContent="center">
            <Box w="3px" h="18px" bg="black" />
          </Box>
          <Text>Stage starts here</Text>
        </Box>
        <Box display="flex" alignItems="center" gap="3" fontSize="sm">
          <Box w="68px" display="flex" justifyContent="center">
            <svg width="40" height="6" aria-hidden>
              <line x1="2" y1="3" x2="38" y2="3" stroke="#2563EB" strokeWidth="3" strokeDasharray="8 7" strokeLinecap="round" />
            </svg>
          </Box>
          <Text>Where the route starts and ends</Text>
        </Box>
      </Grid>
    </Box>
  )
}

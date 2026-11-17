import { Box, Grid, Text } from '@chakra-ui/react'
import { PaletteSwatch } from '@/components/editor/PaletteSwatch'
import { StatusSwatch } from '@/components/StatusIcon'
import { footerHeight, footerMarkup, leadMarker, renderNode, wrapText, type CompiledNode, type NodeSpec, type Registry } from '@ecm/graph-core'

const SWATCH_W = 68
const SWATCH_H = 22
// Every legend swatch draws its node at this one natural size, so all rows have the same shape and height.
const NATURAL = { w: 150, h: 44 }

/**
 * Draws a node type the way the graph draws it, using the graph's own drawing code and the backend registry spec.
 * By default it is a small legend swatch scaled to fit 68 by 22. Pass `size` to draw it at that real size instead,
 * with `label` as its text (the palette does this, so the node carries its own name).
 * Condition and deadline are drawn the way the graph draws them: as the footer band inside a step.
 */
export function Swatch({ spec, size, label, fontSize }: { spec: NodeSpec; size?: { w: number; h: number }; label?: string; fontSize?: number }) {
  let vb: [number, number, number, number]
  let markup: string
  if (!size && spec.key === 'condition') {
    // In the legend these are drawn the way the graph draws them: as small pills on a step.
    const pill = footerSample({ conditionText: label ?? 'If…' }, 150)
    vb = [-3, -3, pill.w + 6, pill.h + 6]
    markup = pill.markup
  } else if (!size && spec.key === 'deadline') {
    const chip = footerSample({ deadlineLabel: label ?? 'Dec 1' }, 110)
    vb = [-3, -3, chip.w + 6, chip.h + 6]
    markup = chip.markup
  } else {
    const w = size?.w ?? NATURAL.w
    const h = size?.h ?? NATURAL.h
    const node: CompiledNode = { id: `swatch-${spec.key}`, typeKey: spec.key, x: 0, y: 0, w, h, title: label ?? spec.name, details: '', links: [], condition: [] }
    vb = [-3, -3, w + 6, h + 6]
    markup = renderNode(node, spec, fontSize ? { fontSize } : undefined)
    // The graph draws no title on a group, so when it is shown on its own (the palette) name it explicitly.
    if (size && spec.shape === 'group') {
      const fs = fontSize ?? 14
      const lines = wrapText(label ?? spec.name, w - 28, fs, 600)
      lines.forEach((line, i) => {
        markup += `<text x="${w / 2}" y="${h / 2 + (i - (lines.length - 1) / 2) * fs * 1.4 + fs * 0.36}" text-anchor="middle" style="font-size:${fs}px;font-weight:600" fill="#52525b">${line}</text>`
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

/** A small sample step holding only a footer, drawn with the graph's own footer code. */
function footerSample(deco: { conditionText?: string; deadlineLabel?: string }, w: number): { markup: string; w: number; h: number } {
  const h = footerHeight(deco, w)
  return { markup: `<rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="#fff" stroke="#000" stroke-width="1.4"/>${footerMarkup(deco, 0, 0, w, h)}`, w, h }
}

/** One row of the legend: a small drawing on the left, what it is called, and (when different) what it means. */
function Row({ name, meaning, quiet, children }: { name: string; meaning?: string; quiet?: boolean; children: React.ReactNode }) {
  // A `quiet` row shows only its name (what it means is the tooltip), like the editor's "Add to map" list. The others add a short line of explanation.
  return (
    <Box display="flex" alignItems="center" gap="3" minH="32px" py="0.5" title={quiet ? meaning : undefined}>
      <Box w="72px" display="flex" justifyContent="center" flexShrink={0}>
        {children}
      </Box>
      <Box>
        <Text fontSize="13px" lineHeight="1.3">{name}</Text>
        {!quiet && meaning && meaning !== name && (
          <Text fontSize="xs" color="fg.muted" lineHeight="1.3">{meaning}</Text>
        )}
      </Box>
    </Box>
  )
}

/** A condition or deadline footer drawn at its real size, the way it appears inside a step. */
function Mark({ markup }: { markup: { markup: string; w: number; h: number } }) {
  return (
    <svg width={markup.w + 4} height={markup.h + 4} viewBox={`-2 -2 ${markup.w + 4} ${markup.h + 4}`} aria-hidden style={{ display: 'block' }} dangerouslySetInnerHTML={{ __html: markup.markup }} />
  )
}

/** A short sample of a connector, in its own colour, thickness and dash. */
function LineSample({ color, width, dash }: { color: string; width: number; dash?: string | null }) {
  return (
    <svg width="48" height="24" viewBox="0 0 48 24" aria-hidden style={{ display: 'block' }}>
      <line x1="3" y1="12" x2="45" y2="12" stroke={color} strokeWidth={width} strokeDasharray={dash ?? undefined} strokeLinecap="round" />
    </svg>
  )
}

/** A column heading in the same quiet style as the editor's "Add to map" list. */
function Heading({ children }: { children: React.ReactNode }) {
  return <Text fontSize="xs" fontWeight="semibold" color="fg.muted" mb="1">{children}</Text>
}

/**
 * The roadmap legend, laid out like the editor's "Add to map" list, as one narrow column that sits beside the map (or below it on a small screen): small drawings, each with its name. It covers everything a
 * reader can meet on the map: the kinds of step, the marks on a step (condition and deadline), the start and end lines, the stage divider and
 * the connectors. It is derived from the site-wide registry, so every roadmap shows the same one and a new type appears without a change here.
 */
export function Legend({ registry, bare = false }: { registry: Registry; bare?: boolean }) {
  // Condition and deadline are marks on a step, not steps of their own, so they have their own column below.
  const MARKS = new Set(['condition', 'deadline'])
  const ORDER = ['key_step', 'mandatory', 'optional', 'anytime', 'recommended', 'alternative', 'callout', 'milestone', 'group_box', 'subroadmap_group']
  const known = ORDER.map((k) => registry.nodes[k]).filter((n): n is NodeSpec => !!n)
  // Fallback: any other node type an editor adds to the registry still gets a row, instead of silently missing.
  const extra = Object.values(registry.nodes).filter((n) => !ORDER.includes(n.key) && !MARKS.has(n.key))
  const steps = [...known, ...extra]
  const condition = registry.nodes['condition']
  const deadline = registry.nodes['deadline']
  // The start and end line has its own row, so it is not repeated among the connectors; the stage divider too.
  const connectors = Object.values(registry.connectors).filter((c) => c.key !== 'lead' && c.key !== 'stage_divider')
  const divider = registry.connectors['stage_divider']
  return (
    <Box bg={bare ? undefined : 'white'} borderRadius={bare ? undefined : 'lg'} p={bare ? '0' : '4'} aria-label="Legend" role="group">
      {!bare && (
        <Text fontWeight="semibold" mb="3">
          Legend
        </Text>
      )}
      {steps.length === 0 && (
        <Text fontSize="sm" color="fg.muted">
          The legend is not available right now.
        </Text>
      )}
      <Grid templateColumns="1fr" gap="4">
        <Box>
          <Heading>STEPS</Heading>
          {steps.map((spec) => (
            <Row key={spec.key} name={spec.name} meaning={spec.meaning} quiet>
              <PaletteSwatch spec={spec} />
            </Row>
          ))}
        </Box>
        <Box>
          <Heading>ON A STEP</Heading>
          {condition && (
            <Row name="Condition" meaning={condition.meaning || 'Who the step is for'}>
              <Mark markup={footerSample({ conditionText: 'If…' }, 120)} />
            </Row>
          )}
          {deadline && (
            <Row name="Deadline" meaning={deadline.meaning || 'The date by which it is due'}>
              <Mark markup={footerSample({ deadlineLabel: 'Dec 1' }, 110)} />
            </Row>
          )}
          <Box mt="3">
            <Heading>ON THE MAP</Heading>
            <Row name="Start" meaning="Where the route begins">
              <svg width="48" height="24" viewBox="0 0 48 24" aria-hidden style={{ display: 'block' }}>
                <line x1="9" y1="12" x2="45" y2="12" stroke="#2563EB" strokeWidth="3" strokeDasharray="6 5" strokeLinecap="round" />
                <g dangerouslySetInnerHTML={{ __html: leadMarker('start', { x: 8, y: 12 }, '#2563EB', 'left') }} />
              </svg>
            </Row>
            <Row name="End" meaning="Where the route finishes">
              <svg width="48" height="24" viewBox="0 0 48 24" aria-hidden style={{ display: 'block' }}>
                <line x1="3" y1="12" x2="39" y2="12" stroke="#2563EB" strokeWidth="3" strokeDasharray="6 5" strokeLinecap="round" />
                <g dangerouslySetInnerHTML={{ __html: leadMarker('end', { x: 40, y: 12 }, '#2563EB', 'right') }} />
              </svg>
            </Row>
            <Row name="Stage divider" meaning={divider?.meaning || 'A new stage starts here'}>
              <Box w="4px" h="20px" bg={divider?.color ?? 'black'} />
            </Row>
          </Box>
        </Box>
        <Box>
          <Heading>CONNECTORS</Heading>
          {connectors.map((c) => (
            <Row key={c.key} name={c.name} meaning={c.meaning}>
              <LineSample color={c.color} width={c.width} dash={c.dash} />
            </Row>
          ))}
        </Box>
        <Box>
          <Heading>YOUR PROGRESS</Heading>
          <Row name="Done" quiet><StatusSwatch status="done" /></Row>
          <Row name="In progress" quiet><StatusSwatch status="in_progress" /></Row>
          <Row name="Skipped (struck through)" quiet><StatusSwatch status="skipped" /></Row>
        </Box>
      </Grid>
    </Box>
  )
}

import { Box, Grid, Text } from '@chakra-ui/react'
import { PaletteSwatch } from '@/components/editor/PaletteSwatch'
import { footerHeight, footerMarkup, leadMarker, NODE_GROUPS, renderNode, wrapText, type CompiledNode, type NodeSpec, type Registry, type Size } from '@purratrix/graph-core'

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
export function Swatch({ spec, size, label, fontSize }: { spec: NodeSpec; size?: Size; label?: string; fontSize?: number }) {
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

/** A condition or deadline band drawn at its real size, the way it appears at the bottom of a step. */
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

/** The start and end lines, each with what it means. Shared by the legend and the editor's list of lines. */
export function StartEndRows() {
  return (
    <>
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
    </>
  )
}

/**
 * The kinds of line drawn between steps (route, dotted), each a short sample in its own colour, thickness and dash with what it means. The start and end
 * line and the stage divider have rows of their own, so they are not repeated here. Shared by the legend and the editor's list of lines.
 */
export function ConnectorRows({ registry }: { registry: Registry }) {
  const connectors = Object.values(registry.connectors).filter((c) => c.key !== 'lead' && c.key !== 'stage_divider')
  return (
    <>
      {connectors.map((c) => (
        <Row key={c.key} name={c.name} meaning={c.meaning}>
          <LineSample color={c.color} width={c.width} dash={c.dash} />
        </Row>
      ))}
    </>
  )
}

/** Older registries still list condition and deadline as node types. They are fields on a step, not types, so they are left out of the step groups and shown under "On a step" instead. */
const MARK_TYPES = new Set(['condition', 'deadline'])

/** A heading of the legend and the step types under it. */
export type StepTypeGroup = {
  /** The group's key. */
  key: string
  /** Its heading. */
  name: string
  /** Its step types, in order. */
  types: NodeSpec[]
}

/**
 * The step types sorted into their legend groups (main route, tasks under a step, notes and goals, grouping), each group in its own order.
 * A type with no group, such as one added before groups existed, is listed under "Other steps" instead of silently going missing.
 */
export function groupedStepTypes(registry: Registry): StepTypeGroup[] {
  const steps = Object.values(registry.nodes).filter((n) => !MARK_TYPES.has(n.key))
  const byOrder = (a: NodeSpec, b: NodeSpec) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name)
  const known = new Set<string>(NODE_GROUPS.map((g) => g.key))
  const groups = NODE_GROUPS.map((g) => ({ key: g.key as string, name: g.name as string, types: steps.filter((n) => n.group === g.key).sort(byOrder) }))
  const other = steps.filter((n) => !n.group || !known.has(n.group)).sort(byOrder)
  if (other.length) groups.push({ key: 'other', name: 'Other steps', types: other })
  return groups.filter((g) => g.types.length > 0)
}

/**
 * The roadmap legend, laid out like the editor's "Add to map" list, as one narrow column that sits beside the map (or below it on a small screen): small drawings, each with its name. It covers everything a
 * reader can meet on the map: the kinds of step, the condition and deadline bands on a step (drawn by the step itself, not node types), the start and end lines, the stage divider and
 * the connectors. Step types are grouped and each shows what it means, since a bare list of names left readers guessing. It is derived from the site-wide registry, so every roadmap shows the same one and a new type appears without a change here.
 */
export function Legend({ registry, bare = false }: { registry: Registry; bare?: boolean }) {
  const steps = groupedStepTypes(registry)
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
        {steps.map(({ key, name, types }) => (
          <Box key={key}>
            <Heading>{name.toUpperCase()}</Heading>
            {types.map((spec) => (
              <Row key={spec.key} name={spec.name} meaning={spec.meaning}>
                <PaletteSwatch spec={spec} />
              </Row>
            ))}
          </Box>
        ))}
        <Box>
          <Heading>ON A STEP</Heading>
          <Row name="Condition" meaning="Who the step is for. If it does not describe you, you can skip the step.">
            <Mark markup={footerSample({ conditionText: 'If…' }, 120)} />
          </Row>
          <Row name="Deadline" meaning="The date by which the step is due.">
            <Mark markup={footerSample({ deadlineLabel: 'Dec 1' }, 110)} />
          </Row>
          <Box mt="3">
            <Heading>ON THE MAP</Heading>
            <StartEndRows />
            <Row name="Stage divider" meaning={divider?.meaning || 'A new stage starts here'}>
              <Box w="4px" h="20px" bg={divider?.color ?? 'black'} />
            </Row>
          </Box>
        </Box>
        <Box>
          <Heading>CONNECTORS</Heading>
          <ConnectorRows registry={registry} />
        </Box>
      </Grid>
    </Box>
  )
}

import { useReactFlow } from '@xyflow/react'
import { Box, Button, Flex, Menu, Portal, Separator, Text } from '@chakra-ui/react'
import { DENSITIES, type Density, type FormatOptions, type FlowEdge, type FlowNode } from '../flow'
import type { ConnectorChoice, Tool } from '../hooks/useEditorKeys'
import { BalancedIcon, ChevronDownIcon, CompactIcon, ComfortableIcon, CursorIcon, DottedIcon, EndsIcon, GridIcon, RouteIcon, ShrinkNodeIcon, SpreadIcon, StepTypeLineIcon, TidyGroupIcon, HandIcon, RedoIcon, RevertIcon, UndoIcon } from '../icons'
import { ToolButton } from './ToolButton'
import { LINE_LEADER } from '@purratrix/graph-core'
import { combosOf, comboText, hint, shortcut } from '@/lib/shortcuts'

const FORMAT_OPTIONS: { key: keyof FormatOptions; name: string; hint: string; icon: React.ReactNode }[] = [
  { key: 'shrinkNodes', name: 'Resize nodes to their text', hint: 'The least width and height each node needs, like double clicking its border', icon: <ShrinkNodeIcon /> },
  { key: 'spread', name: 'Spread nodes evenly in groups', hint: 'Even spacing between the nodes inside each group', icon: <SpreadIcon /> },
  { key: 'shrinkGroups', name: 'Reclaim space in groups', hint: 'Each group shrinks to just hold its nodes and title', icon: <TidyGroupIcon /> },
]

const DENSITY_ICON: Record<Density, React.ReactNode> = { compact: <CompactIcon />, balanced: <BalancedIcon />, comfortable: <ComfortableIcon /> }

const TOOL_ICON: Record<Tool, React.ReactNode> = { select: <CursorIcon />, hand: <HandIcon /> }
const CONNECTOR_ICON: Record<ConnectorChoice, React.ReactNode> = { auto: <StepTypeLineIcon />, route: <RouteIcon />, dotted: <DottedIcon />, ends: <EndsIcon /> }
const CONNECTOR_NAME: Record<ConnectorChoice, string> = { auto: 'Chosen from the two steps', route: 'Route', dotted: 'Dotted', ends: 'Route start and end' }

/** What the `CanvasToolbar` takes. */
export type CanvasToolbarProps = {
  /** Whether a bucket is being edited. */
  isBucket: boolean
  /** The tool in use. */
  tool: Tool
  /** Picks a tool. */
  onTool: (tool: Tool) => void
  /** What a line drawn from a connection point becomes. */
  connector: ConnectorChoice
  /** Picks what a drawn line becomes. */
  onConnector: (c: ConnectorChoice) => void
  /** Undoes the last step. */
  undo: () => void
  /** Redoes the last undone step. */
  redo: () => void
  /** Whether there is anything to undo. */
  canUndo: boolean
  /** Whether there is anything to redo. */
  canRedo: boolean
  /** Goes back to the last saved version. */
  onRevert: () => void
  /** Whether there is anything unsaved. */
  canRevert: boolean
  /** Whether moving and resizing snap to the grid. */
  snap: boolean
  /** Turns snapping on or off. */
  onSnap: (on: boolean) => void
  /** The Format menu's choices. */
  format: FormatOptions
  /** Changes them. */
  onFormat: (patch: Partial<FormatOptions>) => void
  /** How much room Format leaves. */
  density: Density
  /** Changes it. */
  onDensity: (d: Density) => void
  /** Formats the whole canvas. */
  onArrange: (d: Density) => void
  /** Whether the canvas has anything on it. */
  hasNodes: boolean
  /** The zoom, 1 at 100%. */
  zoom: number
  /** Fits the map in view, animated over the given milliseconds. */
  onFit: (duration: number) => void
  /** Opens the keyboard shortcuts. */
  onShortcuts: () => void
  /** Whether this is a Mac, for naming keys. */
  isMac: boolean
  /** The stored key that picks each kind of line (after the line leader key), by line choice. */
  lineKeys?: Partial<Record<ConnectorChoice, string>>
  /** Which of the route's start and end a click on a connection point would place next, or null once both are set. */
  endsNext: 'startLine' | 'endLine' | null
}

/** The floating toolbar at the bottom of the canvas: tools, history, snapping, auto-arrange and zoom. */
export function CanvasToolbar(p: CanvasToolbarProps) {
  const rf = useReactFlow<FlowNode, FlowEdge>()
  return (
    <Flex
      position="absolute"
      bottom="3"
      left="50%"
      transform="translateX(-50%)"
      zIndex={5}
      align="center"
      gap="0.5"
      p="0.5"
      bg="bg.panel"
      borderWidth="1px"
      borderColor="border.muted"
      borderRadius="lg"
      boxShadow="md"
      role="toolbar"
      aria-label="Canvas tools"
    >
      <Menu.Root positioning={{ placement: 'top-start' }} onSelect={(d) => p.onTool(d.value as Tool)}>
        <Flex align="center">
          <Button size="xs" variant="ghost" h="7" minW="7" px="1.5" title={p.tool === 'select' ? `Select tool, ${comboText('V', p.isMac)} (click for the hand tool)` : `Hand tool, ${comboText('H', p.isMac)} (click for the select tool)`} aria-label="Switch tool" onClick={() => p.onTool(p.tool === 'select' ? 'hand' : 'select')}>
            {TOOL_ICON[p.tool]}
          </Button>
          <Menu.Trigger asChild>
            <Button size="xs" variant="ghost" h="7" minW="4" w="4" px="0" title="More tools" aria-label="More tools"><ChevronDownIcon /></Button>
          </Menu.Trigger>
        </Flex>
        <Portal>
          <Menu.Positioner>
            <Menu.Content minW="44">
              <Menu.Item value="select"><CursorIcon />Select<Menu.ItemCommand>{comboText(combosOf(shortcut('tool.select'), p.isMac)[0]!, p.isMac)}</Menu.ItemCommand></Menu.Item>
              <Menu.Item value="hand"><HandIcon />Hand<Menu.ItemCommand>{comboText(combosOf(shortcut('tool.hand'), p.isMac)[0]!, p.isMac)}</Menu.ItemCommand></Menu.Item>
            </Menu.Content>
          </Menu.Positioner>
        </Portal>
      </Menu.Root>
      <Separator orientation="vertical" h="4" mx="0.5" />
      <Menu.Root positioning={{ placement: 'top-start' }} onSelect={(d) => p.onConnector(d.value as ConnectorChoice)}>
        <Menu.Trigger asChild>
          <Button size="xs" variant="ghost" h="7" minW="7" px="1.5" gap="1" title={`Lines drawn from a connection point: ${CONNECTOR_NAME[p.connector]}`} aria-label="Line type">
            {CONNECTOR_ICON[p.connector]}
            <ChevronDownIcon />
          </Button>
        </Menu.Trigger>
        <Portal>
          <Menu.Positioner>
            <Menu.Content minW="56">
              <Menu.ItemGroup>
                <Menu.ItemGroupLabel>Drawn from a connection point</Menu.ItemGroupLabel>
                <Menu.Item value="auto">
                  <Box w="3" fontSize="xs">{p.connector === 'auto' ? '✓' : ''}</Box><StepTypeLineIcon />
                  <Box>
                    <Text>Chosen from the two steps</Text>
                    <Text fontSize="xs" color="fg.muted">A route between key steps, dotted otherwise</Text>
                  </Box>
                  <Menu.ItemCommand>{comboText(combosOf(shortcut('connector.auto'), p.isMac)[0]!, p.isMac)}</Menu.ItemCommand>
                </Menu.Item>
                <Menu.Item value="route">
                  <Box w="3" fontSize="xs">{p.connector === 'route' ? '✓' : ''}</Box><RouteIcon />Route
                  <Menu.ItemCommand>{comboText(combosOf(shortcut('connector.route'), p.isMac)[0]!, p.isMac)}{p.lineKeys?.route ? ` or ${LINE_LEADER} ${p.lineKeys.route}` : ''}</Menu.ItemCommand>
                </Menu.Item>
                <Menu.Item value="dotted">
                  <Box w="3" fontSize="xs">{p.connector === 'dotted' ? '✓' : ''}</Box><DottedIcon />Dotted
                  <Menu.ItemCommand>{comboText(combosOf(shortcut('connector.dotted'), p.isMac)[0]!, p.isMac)}{p.lineKeys?.dotted ? ` or ${LINE_LEADER} ${p.lineKeys.dotted}` : ''}</Menu.ItemCommand>
                </Menu.Item>
                <Menu.Item value="ends" disabled={!p.endsNext}>
                  <Box w="3" fontSize="xs">{p.connector === 'ends' ? '✓' : ''}</Box><EndsIcon />
                  {p.endsNext === 'startLine' ? 'Route start' : p.endsNext === 'endLine' ? 'Route end' : 'Route start and end (both set)'}
                  <Menu.ItemCommand>{comboText(combosOf(shortcut('connector.ends'), p.isMac)[0]!, p.isMac)}{p.lineKeys?.ends ? ` or ${LINE_LEADER} ${p.lineKeys.ends}` : ''}</Menu.ItemCommand>
                </Menu.Item>
              </Menu.ItemGroup>
            </Menu.Content>
          </Menu.Positioner>
        </Portal>
      </Menu.Root>
      <Separator orientation="vertical" h="4" mx="0.5" />
      <ToolButton label={hint('undo', p.isMac)} onClick={p.undo} disabled={!p.canUndo}><UndoIcon /></ToolButton>
      <ToolButton label={hint('redo', p.isMac)} onClick={p.redo} disabled={!p.canRedo}><RedoIcon /></ToolButton>
      <ToolButton label="Discard changes since the last save" onClick={p.onRevert} disabled={!p.canRevert}><RevertIcon /></ToolButton>
      <Separator orientation="vertical" h="4" mx="0.5" />
      <ToolButton label={p.snap ? 'Snap to grid: on (click to turn off)' : 'Snap to grid: off (click to turn on)'} onClick={() => p.onSnap(!p.snap)} active={p.snap}><GridIcon /></ToolButton>
      <Separator orientation="vertical" h="4" mx="0.5" />
      <Menu.Root positioning={{ placement: 'top-start' }} closeOnSelect={false}>
        <Flex align="center">
          <Button size="xs" variant="ghost" h="7" minW="7" px="1.5" disabled={!p.hasNodes} title={`Auto format (${DENSITIES.find((d) => d.key === p.density)!.name})`} aria-label="Auto format" onClick={() => p.onArrange(p.density)}>
            {DENSITY_ICON[p.density]}
          </Button>
          <Menu.Trigger asChild>
            <Button size="xs" variant="ghost" h="7" minW="4" w="4" px="0" title="Auto format settings" aria-label="Auto format settings"><ChevronDownIcon /></Button>
          </Menu.Trigger>
        </Flex>
        <Portal>
          <Menu.Positioner>
            <Menu.Content minW="72">
              <Menu.RadioItemGroup value={p.density} onValueChange={(e) => p.onDensity(e.value as Density)}>
                <Menu.ItemGroupLabel>Spacing</Menu.ItemGroupLabel>
                {DENSITIES.map((d) => (
                  <Menu.RadioItem key={d.key} value={d.key}>
                    <Menu.ItemIndicator />
                    {DENSITY_ICON[d.key]}
                    <Box>
                      <Text fontWeight="500">{d.name}</Text>
                      <Text fontSize="xs" color="fg.muted">{d.hint}</Text>
                    </Box>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioItemGroup>
              <Menu.Separator />
              <Menu.ItemGroup>
                <Menu.ItemGroupLabel>Also</Menu.ItemGroupLabel>
                {FORMAT_OPTIONS.map((o) => (
                  <Menu.CheckboxItem key={o.key} value={o.key} checked={p.format[o.key]} onCheckedChange={(on) => p.onFormat({ [o.key]: on })}>
                    <Menu.ItemIndicator />
                    {o.icon}
                    <Box>
                      <Text fontWeight="500">{o.name}</Text>
                      <Text fontSize="xs" color="fg.muted">{o.hint}</Text>
                    </Box>
                  </Menu.CheckboxItem>
                ))}
              </Menu.ItemGroup>
            </Menu.Content>
          </Menu.Positioner>
        </Portal>
      </Menu.Root>
      <Separator orientation="vertical" h="4" mx="0.5" />
      <ToolButton label="Zoom out" onClick={() => void rf.zoomOut({ duration: 150 })}><Text fontSize="md" lineHeight="1">−</Text></ToolButton>
      <Text fontSize="xs" minW="9" textAlign="center" color="fg.muted" aria-label="Current zoom">{Math.round(p.zoom * 100)}%</Text>
      <ToolButton label="Zoom in" onClick={() => void rf.zoomIn({ duration: 150 })}><Text fontSize="md" lineHeight="1">+</Text></ToolButton>
      <Button size="xs" variant="ghost" h="7" px="2" title="Zoom to fit" aria-label="Zoom to fit" onClick={() => p.onFit(200)}>Fit</Button>
      <Separator orientation="vertical" h="4" mx="0.5" />
      <ToolButton label={hint('help', p.isMac, 'Keyboard shortcuts')} onClick={p.onShortcuts}><Text fontSize="sm" fontWeight="semibold" lineHeight="1">?</Text></ToolButton>
    </Flex>
  )
}

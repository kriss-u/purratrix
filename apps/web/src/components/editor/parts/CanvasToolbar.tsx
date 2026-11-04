import { useReactFlow } from '@xyflow/react'
import { Box, Button, Flex, Menu, Portal, Separator, Text } from '@chakra-ui/react'
import { DENSITIES, type Density } from '../arrange'
import type { FlowEdge, FlowNode } from '../convert'
import type { Tool } from '../hooks/useEditorKeys'
import { BalancedIcon, ChevronDownIcon, CompactIcon, ComfortableIcon, CursorIcon, GridIcon, HandIcon, TidyGroupIcon, RedoIcon, RevertIcon, RouteIcon, UndoIcon } from '../icons'
import { ToolButton } from './ToolButton'

const DENSITY_ICON: Record<Density, React.ReactNode> = { compact: <CompactIcon />, balanced: <BalancedIcon />, comfortable: <ComfortableIcon /> }

function tidyLabel(isBlock: boolean, tidy: boolean): string {
  if (isBlock) return tidy ? 'Tidy this block: on (its steps are fitted and spread evenly everywhere it is placed)' : 'Tidy this block: off (its steps keep the sizes and places you gave them)'
  return tidy ? 'Tidy groups when auto-arranging: on (fits the steps, spreads them evenly, shrinks the group to hold them)' : 'Tidy groups when auto-arranging: off'
}

type Props = {
  isBlock: boolean
  tool: Tool
  onTool: (tool: Tool) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  onRevert: () => void
  canRevert: boolean
  snap: boolean
  onSnap: (on: boolean) => void
  tidy: boolean
  onTidy: (on: boolean) => void
  density: Density
  onDensity: (d: Density) => void
  onArrange: (d: Density) => void
  onRouteAll: () => void
  hasNodes: boolean
  hasEdges: boolean
  zoom: number
  onFit: (duration: number) => void
}

/** The floating toolbar at the bottom of the canvas: tools, history, snapping, auto-arrange and zoom. */
export function CanvasToolbar(p: Props) {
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
          <Button size="xs" variant="ghost" h="7" minW="7" px="1.5" title={p.tool === 'select' ? 'Select tool (click for the hand tool)' : 'Hand tool (click for the select tool)'} aria-label="Switch tool" onClick={() => p.onTool(p.tool === 'select' ? 'hand' : 'select')}>
            {p.tool === 'select' ? <CursorIcon /> : <HandIcon />}
          </Button>
          <Menu.Trigger asChild>
            <Button size="xs" variant="ghost" h="7" minW="4" w="4" px="0" title="More tools" aria-label="More tools"><ChevronDownIcon /></Button>
          </Menu.Trigger>
        </Flex>
        <Portal>
          <Menu.Positioner>
            <Menu.Content minW="44">
              <Menu.Item value="select"><CursorIcon />Select<Menu.ItemCommand>V</Menu.ItemCommand></Menu.Item>
              <Menu.Item value="hand"><HandIcon />Hand<Menu.ItemCommand>H</Menu.ItemCommand></Menu.Item>
            </Menu.Content>
          </Menu.Positioner>
        </Portal>
      </Menu.Root>
      <Separator orientation="vertical" h="4" mx="0.5" />
      <ToolButton label="Undo (Ctrl/Cmd+Z)" onClick={p.undo} disabled={!p.canUndo}><UndoIcon /></ToolButton>
      <ToolButton label="Redo (Ctrl/Cmd+Shift+Z)" onClick={p.redo} disabled={!p.canRedo}><RedoIcon /></ToolButton>
      <ToolButton label="Discard changes since the last save" onClick={p.onRevert} disabled={!p.canRevert}><RevertIcon /></ToolButton>
      <Separator orientation="vertical" h="4" mx="0.5" />
      <ToolButton label={p.snap ? 'Snap to grid: on (click to turn off)' : 'Snap to grid: off (click to turn on)'} onClick={() => p.onSnap(!p.snap)} active={p.snap}><GridIcon /></ToolButton>
      <ToolButton label={tidyLabel(p.isBlock, p.tidy)} onClick={() => p.onTidy(!p.tidy)} active={p.tidy}><TidyGroupIcon /></ToolButton>
      <Menu.Root positioning={{ placement: 'top-start' }} onSelect={(d) => p.onDensity(d.value as Density)}>
        <Flex align="center">
          <Button size="xs" variant="ghost" h="7" minW="7" px="1.5" disabled={!p.hasNodes} title={`Auto-arrange the steps (${DENSITIES.find((d) => d.key === p.density)!.name})`} aria-label="Auto-arrange the steps" onClick={() => p.onArrange(p.density)}>
            {DENSITY_ICON[p.density]}
          </Button>
          <Menu.Trigger asChild>
            <Button size="xs" variant="ghost" h="7" minW="4" w="4" px="0" disabled={!p.hasNodes} title="Choose the spacing" aria-label="Choose the spacing"><ChevronDownIcon /></Button>
          </Menu.Trigger>
        </Flex>
        <Portal>
          <Menu.Positioner>
            <Menu.Content minW="64">
              {DENSITIES.map((d) => (
                <Menu.Item key={d.key} value={d.key}>
                  {DENSITY_ICON[d.key]}
                  <Box>
                    <Text fontWeight={p.density === d.key ? '700' : '500'}>{d.name}</Text>
                    <Text fontSize="xs" color="fg.muted">{d.hint}</Text>
                  </Box>
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Positioner>
        </Portal>
      </Menu.Root>
      <ToolButton label="Auto-route all connectors" onClick={p.onRouteAll} disabled={!p.hasEdges}><RouteIcon /></ToolButton>
      <Separator orientation="vertical" h="4" mx="0.5" />
      <ToolButton label="Zoom out" onClick={() => void rf.zoomOut({ duration: 150 })}><Text fontSize="md" lineHeight="1">−</Text></ToolButton>
      <Text fontSize="xs" minW="9" textAlign="center" color="fg.muted" aria-label="Current zoom">{Math.round(p.zoom * 100)}%</Text>
      <ToolButton label="Zoom in" onClick={() => void rf.zoomIn({ duration: 150 })}><Text fontSize="md" lineHeight="1">+</Text></ToolButton>
      <Button size="xs" variant="ghost" h="7" px="2" title="Zoom to fit" aria-label="Zoom to fit" onClick={() => p.onFit(200)}>Fit</Button>
    </Flex>
  )
}

import { Box, Grid, Text } from '@chakra-ui/react'
import { iconSvg, type NodeSpec, type Registry } from '@ecm/graph-core'

/**
 * Draws a small swatch of a node type for the legend, using the same registry spec the graph uses.
 */
function Swatch({ spec }: { spec: NodeSpec }) {
  const dash = spec.shape === 'dashed_box' ? '4 3' : undefined
  const fill = spec.fill === 'transparent' ? 'none' : spec.fill
  const radius = spec.shape === 'pill' ? 11 : Math.min(spec.radius, 6)
  const markup =
    spec.icon === 'star' || spec.icon === 'arrow-left-right'
      ? iconSvg(spec.icon, 15, 11)
      : `<rect x="1.5" y="1.5" width="${spec.shape === 'chip' ? 46 : 54}" height="19" rx="${radius}" fill="${fill}" stroke="${spec.border}" stroke-width="${Math.min(spec.borderWidth, 2)}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>${spec.icon ? iconSvg(spec.icon, 14, 11, spec.text) : ''}`
  return <svg width="58" height="22" viewBox="0 0 58 22" aria-hidden dangerouslySetInnerHTML={{ __html: markup }} />
}

/**
 * The roadmap legend. It is derived from the site-wide registry, so every roadmap shows the same one.
 */
export function Legend({ registry }: { registry: Registry }) {
  const ORDER = ['key_step', 'sub_step', 'optional', 'anytime', 'recommended', 'alternative', 'condition', 'deadline', 'callout', 'milestone', 'subroadmap_group']
  const items = ORDER.map((k) => registry.nodes[k]).filter((n): n is NodeSpec => !!n)
  return (
    <Box bg="white" borderRadius="lg" p="5" aria-label="Legend" role="group">
      <Text fontWeight="semibold" mb="3">
        Legend
      </Text>
      <Grid templateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }} templateRows={{ md: 'repeat(4, auto)' }} gridAutoFlow={{ md: 'column' }} gap="3" columnGap="6">
        {items.map((spec) => (
          <Box key={spec.key} display="flex" alignItems="center" gap="3" fontSize="sm">
            <Swatch spec={spec} />
            <Text>{spec.meaning}</Text>
          </Box>
        ))}
        <Box display="flex" alignItems="center" gap="3" fontSize="sm">
          <Box w="58px" display="flex" justifyContent="center">
            <Box w="3px" h="18px" bg="black" />
          </Box>
          <Text>Stage starts here</Text>
        </Box>
      </Grid>
    </Box>
  )
}

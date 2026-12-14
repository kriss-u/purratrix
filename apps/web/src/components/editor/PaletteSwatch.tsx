import { iconSvg, type NodeSpec } from '@purratrix/graph-core'

const W = 48
const H = 24

/**
 * A small drawing of a node type for the palette: the shape in the type's own fill, border and corners, its icon
 * inside when it has one that can be drawn, and a blank line standing in for the text. Everything comes from the
 * backend registry spec, so a new type shows up here without any change to this component.
 */
export function PaletteSwatch({ spec }: { spec: NodeSpec }) {
  const container = spec.shape === 'container' || spec.shape === 'group'
  const noBorder = spec.border === 'none' || spec.borderWidth === 0
  const stroke = noBorder ? '#a1a1aa' : spec.border
  const fill = spec.fill === 'transparent' ? 'none' : spec.fill
  const dash = spec.shape === 'dashed_box' ? '4 3' : undefined
  const radius = spec.shape === 'pill' || spec.shape === 'chip' ? (H - 3) / 2 : Math.min(spec.radius, 6)
  const iconInner = spec.icon ? iconSvg(spec.icon, 0, 0, spec.text) : ''
  const hasIcon = iconInner !== ''
  const lineX = hasIcon ? 25 : 10
  const markup =
    `<rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" rx="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="${Math.min(Math.max(spec.borderWidth, 1), 2)}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>` +
    (hasIcon ? `<g transform="translate(14 12) scale(0.62)">${iconInner}</g>` : '') +
    (container ? '' : `<rect x="${lineX}" y="10.5" width="${W - lineX - 9}" height="3" rx="1.5" fill="${spec.text}" opacity="0.45"/>`)
  return <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden style={{ display: 'block', flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: markup }} />
}

import { GUIDE_COLOR } from '../editorConstants'
import type { Guide, GuideBox } from '../guides'

/** Draws smart guides over the canvas: lines through aligned edges and centres, and measured gaps. Canvas units are turned into screen pixels. */
export function GuideLines({ guides, boxes, vx, vy, zoom }: { guides: Guide[]; boxes: GuideBox[]; vx: number; vy: number; zoom: number }) {
  const sx = (x: number) => x * zoom + vx
  const sy = (y: number) => y * zoom + vy
  return (
    <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 7, overflow: 'visible' }} aria-hidden>
      {boxes.map((b, i) => (
        <rect key={`b${i}`} x={sx(b.x)} y={sy(b.y)} width={b.w * zoom} height={b.h * zoom} fill={GUIDE_COLOR} fillOpacity={0.06} stroke={GUIDE_COLOR} strokeWidth={1} strokeDasharray="4 3" />
      ))}
      {guides.map((g, i) => {
        if (g.kind === 'align') {
          return g.axis === 'x' ? (
            <line key={i} x1={sx(g.pos)} x2={sx(g.pos)} y1={sy(g.from)} y2={sy(g.to)} stroke={GUIDE_COLOR} strokeWidth={1} />
          ) : (
            <line key={i} y1={sy(g.pos)} y2={sy(g.pos)} x1={sx(g.from)} x2={sx(g.to)} stroke={GUIDE_COLOR} strokeWidth={1} />
          )
        }
        const [x1, y1, x2, y2] = g.axis === 'x' ? [sx(g.from), sy(g.cross), sx(g.to), sy(g.cross)] : [sx(g.cross), sy(g.from), sx(g.cross), sy(g.to)]
        const label = String(Math.round(g.to - g.from))
        const lx = (x1 + x2) / 2
        const ly = (y1 + y2) / 2
        const tick = 4
        return (
          <g key={i} stroke={GUIDE_COLOR} strokeWidth={1}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} />
            {g.axis === 'x' ? (
              <>
                <line x1={x1} x2={x1} y1={y1 - tick} y2={y1 + tick} />
                <line x1={x2} x2={x2} y1={y2 - tick} y2={y2 + tick} />
              </>
            ) : (
              <>
                <line y1={y1} y2={y1} x1={x1 - tick} x2={x1 + tick} />
                <line y1={y2} y2={y2} x1={x2 - tick} x2={x2 + tick} />
              </>
            )}
            <text x={g.axis === 'x' ? lx : lx + 6} y={g.axis === 'x' ? ly - 5 : ly + 3} textAnchor={g.axis === 'x' ? 'middle' : 'start'} fontSize={8} fontWeight={500} fill={GUIDE_COLOR} stroke="none">{label}</text>
          </g>
        )
      })}
    </svg>
  )
}

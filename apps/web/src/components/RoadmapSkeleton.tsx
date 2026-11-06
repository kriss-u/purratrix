import { chakra } from '@chakra-ui/react'

/** Steps and cards of a made-up roadmap, as percentages of the map: [x, y, width, height, filled]. Filled ones stand for the main steps. */
const BOXES: [number, number, number, number, boolean][] = [
  [6, 6, 14, 5, true], [26, 6, 14, 5, true], [46, 6, 14, 5, true], [66, 6, 14, 5, true],
  [6, 16, 14, 14, false], [46, 16, 14, 20, false], [84, 12, 11, 12, false],
  [14, 42, 14, 5, true], [36, 42, 14, 5, true], [58, 42, 14, 5, true], [78, 42, 14, 5, true],
  [36, 52, 16, 9, false], [78, 52, 14, 14, false],
  [22, 70, 14, 5, true], [44, 70, 14, 5, true], [66, 70, 14, 5, true],
  [44, 79, 16, 9, false], [66, 79, 14, 14, false],
  [30, 92, 14, 5, true], [52, 92, 14, 5, true],
]

/** Connectors between them, as [x1, y1, x2, y2] in percent. */
const LINES: [number, number, number, number][] = [
  [20, 8.5, 26, 8.5], [40, 8.5, 46, 8.5], [60, 8.5, 66, 8.5],
  [13, 11, 13, 16], [53, 11, 53, 16], [73, 11, 73, 34], [73, 34, 85, 34], [85, 24, 85, 34],
  [28, 44.5, 36, 44.5], [50, 44.5, 58, 44.5], [72, 44.5, 78, 44.5],
  [43, 47, 43, 52], [85, 47, 85, 52], [73, 34, 73, 42], [21, 34, 21, 42], [21, 34, 73, 34],
  [36, 72.5, 44, 72.5], [58, 72.5, 66, 72.5], [51, 75, 51, 79], [73, 75, 73, 79],
  [21, 47, 21, 70], [73, 47, 73, 70], [37, 94.5, 52, 94.5], [37, 75, 37, 92],
]

/**
 * A roadmap-shaped placeholder: a few rows of steps with cards and connectors, in the proportions of the real map and fitted the way it will be
 * (never larger than actual size, centred), so the real map takes over without anything moving.
 */
export function RoadmapSkeleton({ width, height }: { width: number; height: number }) {
  const x = (p: number) => (p / 100) * width
  const y = (p: number) => (p / 100) * height
  return (
    <chakra.svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" w="full" h="full" aria-hidden css={{ maxWidth: `${width}px`, maxHeight: `${height}px`, animation: 'pulse 1.6s ease-in-out infinite' }}>
      {LINES.map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x(x1)} y1={y(y1)} x2={x(x2)} y2={y(y2)} stroke="#e1e1e6" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      ))}
      {BOXES.map(([bx, by, bw, bh, filled], i) => (
        <rect key={i} x={x(bx)} y={y(by)} width={x(bw)} height={y(bh)} rx={Math.min(width, height) / 90} fill={filled ? '#e4e4e9' : '#efeff2'} stroke="#e1e1e6" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      ))}
    </chakra.svg>
  )
}

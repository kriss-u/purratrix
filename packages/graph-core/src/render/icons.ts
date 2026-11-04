/**
 * Draws a small icon glyph centered at the given point. Unknown icon names render nothing.
 */
export function iconSvg(name: string | null, cx: number, cy: number, color = '#000'): string {
  switch (name) {
    case 'star':
      return `<circle cx="${cx}" cy="${cy}" r="9" fill="#16A34A"/><path d="M${cx} ${cy - 5}l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#fff"/>`
    case 'asterisk':
      return `<circle cx="${cx}" cy="${cy}" r="9" fill="#BE185D"/><path d="M${cx} ${cy - 4.5}v9M${cx - 3.9} ${cy - 2.25}l7.8 4.5M${cx - 3.9} ${cy + 2.25}l7.8-4.5" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round"/>`
    case 'arrow-left-right':
      return `<circle cx="${cx}" cy="${cy}" r="9" fill="#9333EA"/><path d="M${cx - 5} ${cy - 2}h9m-3-3l3 3-3 3M${cx + 5} ${cy + 3}h-9m3-3l-3 3 3 3" stroke="#fff" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    case 'clock':
      return `<circle cx="${cx}" cy="${cy}" r="8" fill="none" stroke="${color}" stroke-width="1.8"/><path d="M${cx} ${cy - 4}v4l3 2" stroke="${color}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
    case 'circle-dashed':
      return `<circle cx="${cx}" cy="${cy}" r="8" fill="none" stroke="${color}" stroke-width="1.6" stroke-dasharray="2.5 2.5"/>`
    case 'info':
      return `<circle cx="${cx}" cy="${cy}" r="7" fill="none" stroke="#0369A1" stroke-width="1.5"/><path d="M${cx} ${cy - 1}v4M${cx} ${cy - 4}v.01" stroke="#0369A1" stroke-width="1.6" stroke-linecap="round"/>`
    case 'flag':
      return `<path d="M${cx - 6} ${cy + 8}V${cy - 8}h12l-2 4 2 4h-12" stroke="${color}" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    case 'play':
      return `<path d="M${cx - 3} ${cy - 5}l8 5-8 5z" fill="${color}"/>`
    case 'stop':
      return `<rect x="${cx - 4.5}" y="${cy - 4.5}" width="9" height="9" rx="1.5" fill="${color}"/>`
    case 'diamond':
      return `<path d="M${cx} ${cy - 4}l4 4-4 4-4-4z" fill="${color}"/>`
    default:
      return ''
  }
}

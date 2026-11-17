import { statusIconSvg, type StatusOrNone } from '@ecm/graph-core'

/**
 * A status icon (done, in progress, skipped, or not started) in the status's own colour, for the buttons that set it. It is never drawn on a step on the
 * map: a marked step is shown by its icon sitting on the step's top border, which `StatusSwatch` shows in the legend and the progress card.
 */
export function StatusIcon({ status, size = 18 }: { status: StatusOrNone; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden style={{ display: 'block', flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: statusIconSvg(status, 10, 10, '#fff', 9) }} />
}

/** A small step with its status icon centred on the top-right corner, as a marked step looks on the map. */
export function StatusSwatch({ status }: { status: StatusOrNone }) {
  const dash = status === 'skipped' ? ' stroke-dasharray="3 2"' : ''
  const step = `<rect x="2" y="7" width="28" height="12" rx="3" fill="#FDE047" stroke="#000" stroke-width="1.2"${dash}/>`
  const badge = status === 'not_started' ? '' : `<circle cx="30" cy="7" r="5.5" fill="#fff"/>${statusIconSvg(status, 30, 7, '#fff', 4.5)}`
  return <svg width="36" height="22" viewBox="0 0 36 22" aria-hidden style={{ display: 'block', flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: step + badge }} />
}

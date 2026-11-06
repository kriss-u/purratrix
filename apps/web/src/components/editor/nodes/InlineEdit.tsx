import { useEffect, useRef, type CSSProperties } from 'react'
import { isMacNow, matches } from '@/lib/shortcuts'

const TITLE_MAX = 120

/**
 * Text edited in place. It selects everything when it opens. Enter or clicking away keeps the change, Escape drops it,
 * and an empty result is dropped too since every title is required.
 */
export function InlineEdit({ value, onDone, onType, allowEmpty, style }: { value: string; onDone: (next: string | null) => void; onType?: (text: string) => void; allowEmpty?: boolean; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  const finished = useRef(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    const range = document.createRange()
    range.selectNodeContents(el)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
  }, [])
  const finish = (keep: boolean) => {
    if (finished.current) return
    finished.current = true
    const next = (ref.current?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX)
    onDone(keep && (next || allowEmpty) ? next : null)
  }
  return (
    <div
      ref={ref}
      // nodrag nopan nowheel keep the canvas from treating clicks and keys inside the text as canvas actions.
      className="nodrag nopan nowheel inline-edit"
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      onBlur={() => finish(true)}
      onInput={(e) => onType?.((e.currentTarget.textContent ?? '').replace(/\s+/g, ' ').slice(0, TITLE_MAX))}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (matches(e, 'text.confirm', isMacNow())) {
          e.preventDefault()
          finish(true)
        } else if (matches(e, 'text.cancel', isMacNow())) {
          e.preventDefault()
          finish(false)
        }
      }}
      onPaste={(e) => {
        e.preventDefault()
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' '))
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      style={style}
    >
      {value}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { isTypingTarget } from '../editorUtils'
import { isMacNow, matches } from '@/lib/shortcuts'

export type Tool = 'select' | 'hand'

/** What a line drawn from a connection point becomes: chosen from the two steps (auto), a route, a dotted line, or the start or end of the route. */
export type ConnectorChoice = 'auto' | 'route' | 'dotted' | 'ends'

/**
 * Tool and modifier state from the keyboard. V picks the select tool and H the hand tool (ignored inside text fields and with modifier keys).
 * A, R and D choose what a line drawn from a connection point is (a route or a dotted line); that choice is separate from the tool, so a line can be drawn with either.
 * The start and end choice (E) is made in the editor, since it depends on whether the route already has them.
 * Also tracks whether Space and the group modifier (Alt, or Option on a Mac) are held.
 */
export function useEditorKeys() {
  // Select is the default. Hand is picked from the tool menu (or H); holding Space pans temporarily in either tool.
  const [tool, setTool] = useState<Tool>('select')
  const [connector, setConnector] = useState<ConnectorChoice>('auto')
  // Whether Space is held. React Flow only changes the cursor once the mouse is pressed, so this shows the grab cursor straight away.
  const [spaceDown, setSpaceDown] = useState(false)
  // Whether the group modifier (Alt, or Option on a Mac) is held: steps in a group let clicks through, so the group itself is selected and moved.
  const [altDown, setAltDown] = useState(false)
  const [isMac, setIsMac] = useState(false)
  useEffect(() => setIsMac(/Mac|iPhone|iPad/.test(navigator.platform)), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      if (matches(e, 'tool.select', isMacNow())) setTool('select')
      else if (matches(e, 'tool.hand', isMacNow())) setTool('hand')
      else if (matches(e, 'connector.auto', isMacNow())) setConnector('auto')
      else if (matches(e, 'connector.route', isMacNow())) setConnector('route')
      else if (matches(e, 'connector.dotted', isMacNow())) setConnector('dotted')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (matches(e, 'pan', isMacNow()) && !isTypingTarget(e.target)) setSpaceDown(true)
      if (e.key === 'Alt') setAltDown(true)
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false)
      if (e.key === 'Alt') setAltDown(false)
    }
    const off = () => {
      setSpaceDown(false)
      setAltDown(false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', off)
    }
  }, [])

  return { tool, setTool, connector, setConnector, spaceDown, altDown, isMac }
}

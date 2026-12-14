import type { Dispatch, SetStateAction } from 'react'
import { useEffect, useState } from 'react'
import { isTypingTarget } from '../editorUtils'
import { isMacNow, matches } from '@/lib/shortcuts'

/** The canvas tool: select and move, or pan. */
export type Tool = 'select' | 'hand'

/** What a line drawn from a connection point becomes: chosen from the two steps (auto), a route, a dotted line, or the start or end of the route. */
export type ConnectorChoice = 'auto' | 'route' | 'dotted' | 'ends'

/** What `useEditorKeys` gives the editor. */
export type EditorKeys = {
  /** The tool in use. */
  tool: Tool
  /** Picks a tool. */
  setTool: Dispatch<SetStateAction<Tool>>
  /** What a line drawn from a connection point becomes. */
  connector: ConnectorChoice
  /** Picks it. */
  setConnector: Dispatch<SetStateAction<ConnectorChoice>>
  /** Whether Space is held, which pans in either tool. */
  spaceDown: boolean
  /** Whether the group modifier (Alt, or Option on a Mac) is held. */
  altDown: boolean
  /** Whether this is a Mac, for naming keys. */
  isMac: boolean
}

/**
 * Tool and modifier state from the keyboard. V picks the select tool and H the hand tool (ignored inside text fields and with modifier keys).
 * A, R and D choose what a line drawn from a connection point is (a route or a dotted line); that choice is separate from the tool, so a line can be drawn with either.
 * The start and end choice (E) is made in the editor, since it depends on whether the route already has them.
 * Also tracks whether Space and the group modifier (Alt, or Option on a Mac) are held.
 */
export function useEditorKeys(): EditorKeys {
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

  // Space is the pan key, so it must not also press whatever button kept focus after a click (a toolbar tool, a menu trigger that reopens its menu, Publish).
  // Its default is cancelled on the way down and up, before any handler sees it: a button clicks on Space's keyup, and Chakra's menus skip a cancelled key.
  // Nothing is stopped, so React Flow still pans. Space still works in text fields, inside an open menu or dialog, and Enter still presses a focused button.
  useEffect(() => {
    const swallow = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return
      const el = e.target instanceof Element ? e.target : null
      if (!el?.closest('button, [role="button"], a[href], [role="tab"]')) return
      if (el.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return
      e.preventDefault()
    }
    window.addEventListener('keydown', swallow, true)
    window.addEventListener('keyup', swallow, true)
    return () => {
      window.removeEventListener('keydown', swallow, true)
      window.removeEventListener('keyup', swallow, true)
    }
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

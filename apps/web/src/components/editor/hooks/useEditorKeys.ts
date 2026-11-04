import { useEffect, useState } from 'react'
import { isTypingTarget } from '../editorUtils'

export type Tool = 'select' | 'hand'

/**
 * Tool and modifier state from the keyboard. V picks the select tool and H the hand tool (ignored inside text fields and with modifier keys).
 * Also tracks whether Space and the group modifier (Alt, or Option on a Mac) are held.
 */
export function useEditorKeys() {
  // Select is the default. Hand is picked from the tool menu (or H); holding Space pans temporarily in either tool.
  const [tool, setTool] = useState<Tool>('select')
  // Whether Space is held. React Flow only changes the cursor once the mouse is pressed, so this shows the grab cursor straight away.
  const [spaceDown, setSpaceDown] = useState(false)
  // Whether the group modifier (Alt, or Option on a Mac) is held: steps in a group let clicks through, so the group itself is selected and moved.
  const [altDown, setAltDown] = useState(false)
  const [isMac, setIsMac] = useState(false)
  useEffect(() => setIsMac(/Mac|iPhone|iPad/.test(navigator.platform)), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      const key = e.key.toLowerCase()
      if (key === 'v') setTool('select')
      else if (key === 'h') setTool('hand')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTypingTarget(e.target)) setSpaceDown(true)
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

  return { tool, setTool, spaceDown, altDown, isMac }
}

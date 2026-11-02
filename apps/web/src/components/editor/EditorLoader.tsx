'use client'

import { useEffect, useState } from 'react'
import { Editor, type EditorProps } from './Editor'

/**
 * Mounts the editor only in the browser, after hydration. It is admin-only code and needs real layout measurements.
 */
export function EditorLoader(props: EditorProps) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) {
    return <div style={{ height: '100vh' }} aria-busy="true" />
  }
  return <Editor {...props} />
}

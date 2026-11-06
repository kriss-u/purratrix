'use client'

import createCache from '@emotion/cache'
import { CacheProvider } from '@emotion/react'
import { useServerInsertedHTML } from 'next/navigation'
import { useState } from 'react'

/**
 * Collects the styles Emotion (and so Chakra) makes while the server renders, and writes them into the page's head.
 * Without it Emotion puts its style tags inline, in front of the first styled element, which the browser does not expect
 * when it hydrates: React throws the server HTML away and the page shows unstyled until it has drawn again.
 */
export function EmotionRegistry({ children }: { children: React.ReactNode }) {
  const [{ cache, flush }] = useState(() => {
    const cache = createCache({ key: 'css' })
    cache.compat = true
    const insert = cache.insert
    let inserted: { name: string; global: boolean }[] = []
    cache.insert = (...args) => {
      const [selector, serialized] = args
      if (cache.inserted[serialized.name] === undefined) inserted.push({ name: serialized.name, global: selector === '' })
      return insert(...args)
    }
    const flush = () => {
      const prev = inserted
      inserted = []
      return prev
    }
    return { cache, flush }
  })

  useServerInsertedHTML(() => {
    const names = flush()
    if (names.length === 0) return null
    let styles = ''
    let dataEmotionAttribute = cache.key
    const globals: { name: string; style: string }[] = []
    for (const { name, global } of names) {
      const style = cache.inserted[name]
      if (typeof style !== 'string') continue
      if (global) globals.push({ name, style })
      else {
        styles += style
        dataEmotionAttribute += ` ${name}`
      }
    }
    return (
      <>
        {globals.map(({ name, style }) => (
          <style key={name} data-emotion={`${cache.key}-global ${name}`} dangerouslySetInnerHTML={{ __html: style }} />
        ))}
        {styles && <style data-emotion={dataEmotionAttribute} dangerouslySetInnerHTML={{ __html: styles }} />}
      </>
    )
  })

  return <CacheProvider value={cache}>{children}</CacheProvider>
}

import { Badge, Box, Input, Text } from '@chakra-ui/react'
import { useRef, useState } from 'react'
import { isMacNow, matches } from '@/lib/shortcuts'
import type { Banner } from '../editorTypes'

/** What the `BucketTitleField` takes. */
export type BucketTitleFieldProps = {
  /** The bucket's title. */
  initialTitle: string
  /** Whether the bucket has a published version. */
  published: boolean
  /** Saves a new title; left out where renaming is not allowed. */
  rename?: (title: string) => Promise<unknown>
  /** Shows a message across the top. */
  onBanner: (banner: Banner) => void
}

/** The sidebar header when a bucket is being edited: its name (renamed in place) and a note on items. */
export function BucketTitleField({ initialTitle, published, rename, onBanner }: BucketTitleFieldProps) {
  const [title, setTitle] = useState(initialTitle)
  const savedTitle = useRef(initialTitle)

  const commit = async () => {
    const next = title.trim().replace(/\s+/g, ' ')
    if (!next) return setTitle(savedTitle.current)
    if (next === savedTitle.current) return
    try {
      await rename?.(next)
      savedTitle.current = next
      setTitle(next)
      onBanner({ tone: 'ok', text: 'Renamed. Every roadmap that places this block shows the new title.' })
    } catch (error) {
      setTitle(savedTitle.current)
      onBanner({ tone: 'error', text: error instanceof Error ? error.message : 'Could not rename the bucket.' })
    }
  }

  return (
    <Box px="5" pt="5" pb="4" borderBottomWidth="1px" borderColor="border.muted">
      <Input
        size="sm"
        fontSize="lg"
        fontWeight="semibold"
        value={title}
        aria-label="Block title"
        maxLength={100}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (matches(e, 'text.confirm', isMacNow())) e.currentTarget.blur()
          if (matches(e, 'text.cancel', isMacNow())) {
            setTitle(savedTitle.current)
            e.currentTarget.blur()
          }
        }}
        onBlur={() => void commit()}
      />
      <Badge mt="2" variant="outline" colorPalette="teal">{published ? 'Editing draft of a bucket' : 'Bucket, draft'}</Badge>
      <Text fontSize="xs" color="fg.muted" mt="2">Mark where the route begins and finishes with a start and an end line, as in a roadmap. A roadmap that places this block joins its route to the start step and carries on from the end step.</Text>
    </Box>
  )
}

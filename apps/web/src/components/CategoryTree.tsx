'use client'

import { Box, Flex, IconButton, Text } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { ChevronDownIcon } from './editor/icons'

/** What the tree drawing needs to know about a category. */
export type TreeNode = {
  /** The category's id. */
  id: string
  /** The category above it; empty at the top. */
  parentId?: string | null
  /** How deep it is: 1 at the top. */
  depth: number
}

/** How a row is drawn in the tree: what each column left of it shows. */
export type TreeGuide = 'line' | 'none' | 'tee' | 'end'

/** What `treeLayout` works out for the rows. */
export type TreeLayout<T extends TreeNode> = {
  /** Whether a row has categories under it. */
  hasChildren: (r: T) => boolean
  /** For each column left of the row: 'line' (pass straight down), 'none', 'tee' (elbow, line continues) or 'end' (elbow, last sibling). */
  guides: (r: T) => TreeGuide[]
  /** Whether any category above the row is collapsed, so the row is hidden. */
  hidden: (r: T, collapsed: Set<string>) => boolean
}

/** Width of one level of the tree, in pixels. Indents are exact pixels, so every level steps in by the same amount. */
const STEP = 22

/**
 * How to draw each row's tree guides, from rows in tree order (each followed by its sub-categories). For every level above a row there is a column:
 * a straight line where an ancestor still has siblings to come, and in the last column an elbow into the row, carried on down when the row itself
 * has a next sibling.
 */
export function treeLayout<T extends TreeNode>(rows: T[]): TreeLayout<T> {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const kids = new Map<string | null, T[]>()
  for (const r of rows) kids.set(r.parentId ?? null, [...(kids.get(r.parentId ?? null) ?? []), r])
  const hasNext = (r: T) => {
    const sibs = kids.get(r.parentId ?? null) ?? []
    return sibs[sibs.length - 1]?.id !== r.id
  }
  const chain = (r: T) => {
    const out: T[] = []
    for (let x: T | undefined = r; x; x = x.parentId ? byId.get(x.parentId) : undefined) out.unshift(x)
    return out
  }
  return {
    hasChildren: (r: T) => (kids.get(r.id)?.length ?? 0) > 0,
    guides: (r: T): TreeGuide[] => {
      const c = chain(r)
      return c.slice(1).map((n, i) => (i === c.length - 2 ? (hasNext(n) ? 'tee' : 'end') : hasNext(n) ? 'line' : 'none'))
    },
    hidden: (r: T, collapsed: Set<string>) => chain(r).slice(0, -1).some((a) => collapsed.has(a.id)),
  }
}

const line = { position: 'absolute', left: `${STEP / 2}px`, w: '1px', bg: 'gray.300' } as const

function Guide({ kind }: { kind: 'line' | 'none' | 'tee' | 'end' }) {
  return (
    <Box position="relative" w={`${STEP}px`} flexShrink={0} alignSelf="stretch" aria-hidden>
      {kind !== 'none' && <Box {...line} top="0" bottom={kind === 'end' ? '50%' : '0'} />}
      {(kind === 'tee' || kind === 'end') && <Box position="absolute" left={`${STEP / 2}px`} top="50%" w={`${STEP / 2}px`} h="1px" bg="gray.300" />}
    </Box>
  )
}

/**
 * The first cell of a tree row: its guides, a chevron to fold away what is under it (or a gap the same size, so names line up), and the content.
 * In a flat list (search results) `trail` names the categories above, muted, before the content.
 */
export function TreeCellContent({ guides, expandable, expanded, onToggle, label, trail, children }: {
  guides: ('line' | 'none' | 'tee' | 'end')[]
  expandable: boolean
  expanded: boolean
  onToggle: () => void
  label: string
  trail?: string[]
  children: ReactNode
}) {
  return (
    <Flex align="stretch" minH="56px">
      {guides.map((g, i) => <Guide key={i} kind={g} />)}
      <Flex align="center" gap="1" py="2">
        {expandable ? (
          <IconButton
            size="2xs"
            variant="ghost"
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label}`}
            aria-expanded={expanded}
            onClick={onToggle}
            css={{ '& svg': { transition: 'transform 0.15s', transform: expanded ? 'none' : 'rotate(-90deg)' } }}
          >
            <ChevronDownIcon />
          </IconButton>
        ) : trail ? null : (
          <Box w="24px" flexShrink={0} />
        )}
        <Box>
          {trail && trail.length > 0 && <Text fontSize="xs" color="fg.muted" lineHeight="1.2">{trail.join(' › ')}</Text>}
          {children}
        </Box>
      </Flex>
    </Flex>
  )
}

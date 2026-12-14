'use client'

import { Badge, Box, Button, Flex, Grid, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { useMemo, useState } from 'react'
import type { Labels } from '@purratrix/graph-core'
import { CopyToIcon } from '@/components/editor/icons'

/** A card on the home page: a category with what is published under it. */
export type CategoryCard = {
  /** The category's public id. */
  id: string
  /** Its name. */
  name: string
  /** A short form of the name, if it has one. */
  abbreviation?: string | null
  /** The names above it, top first. */
  context: string[]
  /** The top-level category it belongs to, for the filter; empty at the top. */
  top?: string | null
  /** `available`, or `coming_soon` while nothing is published. */
  status: string
  /** Its rows. */
  rows: CardRow[]
}

/** A row of a home page card: a category under the card's, or the card's own roadmaps. */
export type CardRow = {
  /** The row's category id. */
  key: string
  /** The category's name. */
  name: string
  /** `available`, or `coming_soon` while nothing is published. */
  status: string
  /** Its published roadmaps. */
  roadmaps: CardRoadmap[]
}

/** A published roadmap on a card. */
export type CardRoadmap = {
  /** Its address, `/roadmaps/<slug>`. */
  slug: string
  /** Its title. */
  title: string
}

/** "Bachelor's (freshman)" and "Bachelor's (transfer)" are both Bachelor's: the filter groups rows by the part before the bracket. */
const family = (rowName: string) => rowName.replace(/\s*\(.*\)\s*$/, '')

function Filter({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  if (options.length < 2) return null
  return (
    <Flex align="center" gap="2" wrap="wrap" role="group" aria-label={label}>
      <Text fontSize="sm" color="gray.700">{label}</Text>
      {['All', ...options].map((o) => {
        const on = (o === 'All' ? '' : o) === value
        return (
          <Button key={o} size="sm" variant={on ? 'solid' : 'outline'} aria-pressed={on} onClick={() => onChange(o === 'All' ? '' : o)}>
            {o}
          </Button>
        )
      })}
    </Flex>
  )
}

/**
 * The home page's browse section (hi-fi HOME-C1): a card for each category with roadmaps (see categoryCards in the API), filtered by the kind of row
 * (a degree level, say) and by the top-level category it is under (a college), each filter named by its label. A card has no status badge of its own: each row says for itself, with a link
 * to its roadmap when it is available or a "Coming soon" tag when it is not. A card's own roadmaps are listed by title.
 */
export function CategoryGrid({ cards, labels }: { cards: CategoryCard[]; labels: Pick<Labels, 'filterTop' | 'filterRows'> }) {
  const [level, setLevel] = useState('')
  const [top, setTop] = useState('')
  const families = useMemo(() => [...new Set(cards.flatMap((p) => p.rows.filter((l) => l.key !== p.id).map((l) => family(l.name))))], [cards])
  const tops = useMemo(() => [...new Set(cards.map((p) => p.top).filter((c): c is string => !!c))].sort(), [cards])
  const shown = cards.filter((p) => (!level || p.rows.some((l) => family(l.name) === level)) && (!top || p.top === top))

  return (
    <Box>
      <Flex justify="space-between" align="center" wrap="wrap" gap="3" mb="4">
        <Filter label={`${labels.filterRows}:`} options={families} value={level} onChange={setLevel} />
        <Filter label={`${labels.filterTop}:`} options={tops} value={top} onChange={setTop} />
      </Flex>
      <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }} gap="5">
        {shown.map((p) => (
            <Box key={p.id} borderWidth="1px" borderColor="gray.200" borderRadius="lg" p="6" bg="white">
              <Text fontSize="xl" fontWeight="semibold">{p.name}</Text>
              {/* The short form (CSE, CHE) is what readers say, so it sits with where the card is, set apart by a thin divider. */}
              {(p.abbreviation || p.context.length > 0) && (
                <Flex align="center" gap="2" fontSize="sm" color="gray.600">
                  {p.abbreviation && <Text as="span" fontWeight="bold" letterSpacing="0.04em" color="gray.800" aria-label={`Short name ${p.abbreviation}`}>{p.abbreviation}</Text>}
                  {p.abbreviation && p.context.length > 0 && <Box aria-hidden w="1px" h="14px" bg="gray.400" />}
                  {p.context.length > 0 && <Text as="span">{p.context.join(' / ')}</Text>}
                </Flex>
              )}
              {p.rows.length === 0 ? (
                <Text mt="3" fontSize="sm" color="gray.600">Roadmap not built yet</Text>
              ) : (
                <Flex direction="column" gap="2" mt="3">
                  {p.rows.map((l) =>
                    l.status === 'available' ? (
                      l.roadmaps.map((r) => (
                        <Flex key={r.slug} justify="space-between" align="center" gap="3" fontSize="sm">
                          <Text>{l.roadmaps.length > 1 || l.key === p.id ? r.title : l.name}</Text>
                          <NextLink href={`/roadmaps/${r.slug}`} aria-label={`View roadmap: ${p.name}, ${l.name}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500, textDecoration: 'underline', whiteSpace: 'nowrap' }}>
                            View roadmap
                            <CopyToIcon />
                          </NextLink>
                        </Flex>
                      ))
                    ) : (
                      <Flex key={l.key} justify="space-between" align="center" gap="3" fontSize="sm" color="gray.600">
                        <Text>{l.name}</Text>
                        <Badge variant="outline" borderRadius="sm" fontWeight="normal">Coming soon</Badge>
                      </Flex>
                    ),
                  )}
                </Flex>
              )}
            </Box>
        ))}
        {shown.length === 0 && <Text color="gray.600">{cards.length === 0 ? 'No roadmaps are published yet.' : 'Nothing matches these filters.'}</Text>}
      </Grid>
    </Box>
  )
}

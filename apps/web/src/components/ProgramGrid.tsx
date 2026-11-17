'use client'

import { Badge, Box, Button, Flex, Grid, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { useMemo, useState } from 'react'
import { CopyToIcon } from '@/components/editor/icons'

export type ProgramCard = {
  id: string
  name: string
  abbreviation?: string | null
  college?: string | null
  status: string
  levels: { key: string; name: string; status: string; roadmaps: { slug: string; title: string }[] }[]
}

/** "Bachelor's (freshman)" and "Bachelor's (transfer)" are both Bachelor's: the filter groups levels by the part before the bracket. */
const family = (levelName: string) => levelName.replace(/\s*\(.*\)\s*$/, '')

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
 * The home page's "Browse programs" (hi-fi HOME-C1): a card for each program that can be filtered by degree level and by college. A card has no status badge of its own: each degree level says
 * for itself, with a link to its roadmap when it is available or a "Coming soon" tag when it is not.
 */
export function ProgramGrid({ programs }: { programs: ProgramCard[] }) {
  const [level, setLevel] = useState('')
  const [college, setCollege] = useState('')
  const families = useMemo(() => [...new Set(programs.flatMap((p) => p.levels.map((l) => family(l.name))))], [programs])
  const colleges = useMemo(() => [...new Set(programs.map((p) => p.college).filter((c): c is string => !!c))].sort(), [programs])
  const shown = programs.filter((p) => (!level || p.levels.some((l) => family(l.name) === level)) && (!college || p.college === college))

  return (
    <Box>
      <Flex justify="space-between" align="center" wrap="wrap" gap="3" mb="4">
        <Filter label="Degree:" options={families} value={level} onChange={setLevel} />
        <Filter label="College:" options={colleges} value={college} onChange={setCollege} />
      </Flex>
      <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }} gap="5">
        {shown.map((p) => (
            <Box key={p.id} borderWidth="1px" borderColor="gray.200" borderRadius="lg" p="6" bg="white">
              <Text fontSize="xl" fontWeight="semibold">{p.name}</Text>
              {/* The short form (CSE, CHE) is what students say, so it sits with the college, set apart by a thin divider. */}
              {(p.abbreviation || p.college) && (
                <Flex align="center" gap="2" fontSize="sm" color="gray.600">
                  {p.abbreviation && <Text as="span" fontWeight="bold" letterSpacing="0.04em" color="gray.800" aria-label={`Short name ${p.abbreviation}`}>{p.abbreviation}</Text>}
                  {p.abbreviation && p.college && <Box aria-hidden w="1px" h="14px" bg="gray.400" />}
                  {p.college && <Text as="span">{p.college}</Text>}
                </Flex>
              )}
              {p.levels.length === 0 ? (
                <Text mt="3" fontSize="sm" color="gray.600">Roadmap not built yet</Text>
              ) : (
                <Flex direction="column" gap="2" mt="3">
                  {p.levels.map((l) =>
                    l.status === 'available' ? (
                      l.roadmaps.map((r) => (
                        <Flex key={r.slug} justify="space-between" align="center" gap="3" fontSize="sm">
                          <Text>{l.roadmaps.length > 1 ? r.title : l.name}</Text>
                          <NextLink href={`/programs/${r.slug}`} aria-label={`View roadmap: ${p.name}, ${l.name}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500, textDecoration: 'underline', whiteSpace: 'nowrap' }}>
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
        {shown.length === 0 && <Text color="gray.600">{programs.length === 0 ? 'No roadmaps are published yet.' : 'No programs match these filters.'}</Text>}
      </Grid>
    </Box>
  )
}

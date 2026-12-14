'use client'

import { Button, Dialog, Field, Flex, Input, NativeSelect, Portal, Stack, Text } from '@chakra-ui/react'
import { SEASONS, type SeasonT } from '@purratrix/graph-core'
import { useMutation } from '@apollo/client/react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'
import { categoryOptions, levelFor, type CategoryOption } from '@/lib/categories'
import { CloneIcon } from './editor/icons'

const CloneRoadmapMutation = graphql(`
  mutation CloneRoadmap($roadmapId: PublicID!, $categoryId: PublicID!, $degreeLevel: String!, $season: String!, $year: Int!) {
    cloneRoadmap(roadmapId: $roadmapId, categoryId: $categoryId, degreeLevel: $degreeLevel, season: $season, year: $year) {
      id
    }
  }
`)

const SEASON_NAMES: Record<SeasonT, string> = { fall: 'Fall', spring: 'Spring', summer: 'Summer' }

export type CloneSource = { id: string; categoryId: string; degreeLevel: string | null; term: unknown }

/**
 * The Clone dialog for one roadmap: asks for category, degree level and term (starting from the roadmap's own), copies the roadmap into an
 * unpublished draft and opens the editor.
 */
export function CloneRoadmapDialog({ source, levels, categories }: { source: CloneSource; levels: { key: string; name: string }[]; categories: CategoryOption[] }) {
  const options = categoryOptions(categories)
  const term = source.term as { season?: SeasonT; year?: number } | null
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [categoryId, setCategoryId] = useState(source.categoryId)
  const [degree, setDegree] = useState(source.degreeLevel ?? levels[0]?.key ?? '')
  const [season, setSeason] = useState<SeasonT>(term?.season ?? 'fall')
  const [year, setYear] = useState(String(term?.year ?? new Date().getFullYear()))
  const [create, { loading, error }] = useMutation(CloneRoadmapMutation)
  const chooseCategory = (id: string) => {
    setCategoryId(id)
    const level = levelFor(categories, levels, id)
    if (level) setDegree(level)
  }

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}><CloneIcon />Clone</Button>
      <Dialog.Root open={open} onOpenChange={(e) => setOpen(e.open)}>
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content
              as="form"
              onSubmit={async (e: React.FormEvent) => {
                e.preventDefault()
                const result = await create({ variables: { roadmapId: source.id, categoryId, degreeLevel: degree, season, year: Number(year) } }).catch(() => null)
                const id = result?.data?.cloneRoadmap.id
                if (id) router.push(`/admin/roadmaps/${id}`)
              }}
            >
              <Dialog.Header>
                <Dialog.Title>Clone roadmap</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Stack gap="4">
                  <Field.Root required>
                    <Field.Label>Category</Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field value={categoryId} onChange={(e) => chooseCategory(e.target.value)} borderColor="gray.400">
                        {options.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                                      </Field.Root>
                  <Field.Root required>
                    <Field.Label>Degree level</Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field value={degree} onChange={(e) => setDegree(e.target.value)} borderColor="gray.400">
                        {levels.map((l) => (
                          <option key={l.key} value={l.key}>{l.name}</option>
                        ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                                      </Field.Root>
                  <Field.Root required>
                    <Field.Label>Term</Field.Label>
                    <Flex gap="2" w="full">
                      <NativeSelect.Root flex="1">
                        <NativeSelect.Field value={season} onChange={(e) => setSeason(e.target.value as SeasonT)} aria-label="Season" borderColor="gray.400">
                          {SEASONS.map((s) => (
                            <option key={s} value={s}>{SEASON_NAMES[s]}</option>
                          ))}
                        </NativeSelect.Field>
                        <NativeSelect.Indicator />
                      </NativeSelect.Root>
                      <Input w="110px" type="number" min={2000} max={2200} value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year" borderColor="gray.400" />
                    </Flex>
                    <Field.HelperText>The copy keeps the deadline dates when the degree level and term stay the same. Otherwise they are filled in from the defaults for the new ones.</Field.HelperText>
                  </Field.Root>
                  {error && <Text role="alert" color="fg.error" fontSize="sm">{error.message || 'Could not clone the roadmap. Try again.'}</Text>}
                </Stack>
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" loading={loading}>Clone and open editor</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  )
}

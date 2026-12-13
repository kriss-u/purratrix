'use client'

import { Button, Dialog, Field, Flex, Input, NativeSelect, Portal, Stack } from '@chakra-ui/react'
import { SEASONS, type SeasonT } from '@purratrix/graph-core'
import { useMutation } from '@apollo/client/react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'

const CreateRoadmapMutation = graphql(`
  mutation CreateRoadmap($title: String!, $programId: PublicID!, $degreeLevel: String!, $season: String!, $year: Int!) {
    createRoadmap(title: $title, programId: $programId, degreeLevel: $degreeLevel, season: $season, year: $year) {
      id
    }
  }
`)

const SEASON_NAMES: Record<SeasonT, string> = { fall: 'Fall', spring: 'Spring', summer: 'Summer' }

/** The fall term that is coming up: this year's from January to August, next year's after that. */
function upcomingFallYear(): number {
  const now = new Date()
  return now.getMonth() >= 8 ? now.getFullYear() + 1 : now.getFullYear()
}

/**
 * The New roadmap dialog: asks for program, degree level and term, creates an empty draft and opens the editor.
 */
export function NewRoadmapDialog({ levels, programs }: { levels: { key: string; name: string }[]; programs: { id: string; name: string }[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [programId, setProgramId] = useState(programs[0]?.id ?? '')
  const [degree, setDegree] = useState(levels[0]?.key ?? '')
  const [season, setSeason] = useState<SeasonT>('fall')
  const [year, setYear] = useState(String(upcomingFallYear()))
  const [create, { loading, error }] = useMutation(CreateRoadmapMutation)

  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={levels.length === 0 || programs.length === 0}>
        New roadmap
      </Button>
      <Dialog.Root open={open} onOpenChange={(e) => setOpen(e.open)}>
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content
              as="form"
              onSubmit={async (e: React.FormEvent) => {
                e.preventDefault()
                const result = await create({ variables: { title: `${programs.find((p) => p.id === programId)?.name ?? ''} roadmap`, programId, degreeLevel: degree, season, year: Number(year) } }).catch(() => null)
                const id = result?.data?.createRoadmap.id
                if (id) router.push(`/admin/roadmaps/${id}`)
              }}
            >
              <Dialog.Header>
                <Dialog.Title>New roadmap</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Stack gap="4">
                  <Field.Root required>
                    <Field.Label>Program</Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field value={programId} onChange={(e) => setProgramId(e.target.value)} borderColor="gray.400">
                        {programs.map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                    {programs.length === 0 && <Field.HelperText>No programs yet. Add one under Programs.</Field.HelperText>}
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
                    {levels.length === 0 && <Field.HelperText>No degree levels are set up. Add one under Deadlines.</Field.HelperText>}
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
                    <Field.HelperText>Deadline dates are filled in from the defaults for this degree level and term. You can change them later.</Field.HelperText>
                  </Field.Root>
                  {error && <Field.ErrorText>Could not create the roadmap. Try again.</Field.ErrorText>}
                </Stack>
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" loading={loading}>Create and open editor</Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  )
}

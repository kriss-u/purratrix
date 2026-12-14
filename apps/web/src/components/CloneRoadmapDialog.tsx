'use client'

import { Button, Dialog, Field, NativeSelect, Portal, Stack, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'
import { categoryOptions, type CategoryOption } from '@/lib/categories'
import { NO_TERM, TermPicker, termVariables, type PeriodOption } from './TermPicker'
import { CloneIcon } from './editor/icons'

const CloneRoadmapMutation = graphql(`
  mutation CloneRoadmap($roadmapId: PublicID!, $categoryId: PublicID!, $period: String, $year: Int) {
    cloneRoadmap(roadmapId: $roadmapId, categoryId: $categoryId, period: $period, year: $year) {
      id
    }
  }
`)

/** The roadmap being copied, as far as the dialog needs. */
export type CloneSource = {
  /** Its public id. */
  id: string
  /** The category it is in, offered first for the copy. */
  categoryId: string
  /** Its term, unchecked as it arrives, offered first for the copy. */
  term: unknown
}

/**
 * The Clone dialog for one roadmap: asks for the category and term (starting from the roadmap's own), copies the roadmap into an
 * unpublished draft and opens the editor.
 */
export function CloneRoadmapDialog({ source, periods, categories }: { source: CloneSource; periods: PeriodOption[]; categories: CategoryOption[] }) {
  const options = categoryOptions(categories)
  const term = source.term as { period?: string; year?: number } | null
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [categoryId, setCategoryId] = useState(source.categoryId)
  const [period, setPeriod] = useState(term?.period ?? NO_TERM)
  const [year, setYear] = useState(String(term?.year ?? new Date().getFullYear()))
  const [create, { loading, error }] = useMutation(CloneRoadmapMutation)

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
                const result = await create({ variables: { roadmapId: source.id, categoryId, ...termVariables(period, year) } }).catch(() => null)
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
                      <NativeSelect.Field value={categoryId} onChange={(e) => setCategoryId(e.target.value)} borderColor="gray.400">
                        {options.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                                      </Field.Root>
                  <TermPicker periods={periods} period={period} year={year} onPeriod={setPeriod} onYear={setYear} help="The copy keeps its deadline dates when the term and schedule stay the same. Otherwise they are filled in from the schedule for the new term." />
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

'use client'

import { Button, Dialog, Field, Flex, Input, NativeSelect, Portal, Stack } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { graphql } from '@/gql'
import { categoryOptions, placeLabel, type CategoryOption } from '@/lib/categories'
import { NO_TERM, TermPicker, termVariables, type PeriodOption } from './TermPicker'

const CreateRoadmapMutation = graphql(`
  mutation CreateRoadmap($title: String!, $categoryId: PublicID!, $period: String, $year: Int) {
    createRoadmap(title: $title, categoryId: $categoryId, period: $period, year: $year) {
      id
    }
  }
`)

/** A year for a new term: next year from September, since most terms being planned by then start next year; this year before that. */
function upcomingYear(): number {
  const now = new Date()
  return now.getMonth() >= 8 ? now.getFullYear() + 1 : now.getFullYear()
}

/**
 * The New roadmap dialog: asks for the category and, optionally, the term, creates an empty draft and opens the editor. `initialCategory` starts it in
 * the category whose page it is on.
 */
export function NewRoadmapDialog({ periods, categories, initialCategory }: { periods: PeriodOption[]; categories: CategoryOption[]; initialCategory?: string }) {
  const options = categoryOptions(categories)
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [categoryId, setCategoryId] = useState(initialCategory ?? options[0]?.value ?? '')
  const [period, setPeriod] = useState(periods.find((p) => (p.state ?? 'active') === 'active')?.key ?? NO_TERM)
  const [year, setYear] = useState(String(upcomingYear()))
  const [create, { loading, error }] = useMutation(CreateRoadmapMutation)

  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={options.length === 0}>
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
                const result = await create({ variables: { title: `${placeLabel(categories.find((c) => c.id === categoryId)?.path ?? [], ' ')} roadmap`, categoryId, ...termVariables(period, year) } }).catch(() => null)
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
                    <Field.Label>Category</Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field value={categoryId} onChange={(e) => setCategoryId(e.target.value)} borderColor="gray.400">
                        {options.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                    {options.length === 0 && <Field.HelperText>No categories yet. Add one under Categories.</Field.HelperText>}
                  </Field.Root>
                  <TermPicker periods={periods} period={period} year={year} onPeriod={setPeriod} onYear={setYear} help="Deadline dates are filled in from the category's schedule for this term. You can change them later." />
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

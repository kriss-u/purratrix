'use client'

import { Box, Button, Drawer, Field, Flex, Input, InputGroup, NativeSelect, Portal, Stack, Text } from '@chakra-ui/react'
import { useState } from 'react'
import { CloseIcon, FilterIcon, SearchIcon } from './editor/icons'

/** One filter: a dropdown in the side panel. */
export type FilterSelect = {
  /** What the filter is called. */
  label: string
  /** The chosen option's value; empty for all. */
  value: string
  /** Chooses an option. */
  onChange: (value: string) => void
  /** The options. */
  options: FilterOption[]
}

/** An option of a filter. */
export type FilterOption = {
  /** Its value. */
  value: string
  /** What the dropdown says. */
  label: string
}

/**
 * The bar above a table: a search box and a Filters button. The button shows how many filters are on and opens a side panel holding one
 * dropdown per filter. Active filters also appear as removable chips, with the match count and a Clear all button.
 */
export function TableFilters({ search, onSearch, placeholder, selects = [], shown, total }: {
  search: string
  onSearch: (value: string) => void
  placeholder: string
  selects?: FilterSelect[]
  shown: number
  total: number
}) {
  const [open, setOpen] = useState(false)
  const on = selects.filter((s) => s.value !== '')
  const active = search.trim() !== '' || on.length > 0
  const clearAll = () => { onSearch(''); selects.forEach((s) => s.onChange('')) }
  return (
    <Stack gap="3">
      <Flex gap="3" align="center" wrap="wrap">
        <InputGroup startElement={<SearchIcon size={16} />} w={{ base: 'full', md: '300px' }}>
          <Input type="search" aria-label="Search the table" size="sm" borderColor="gray.400" placeholder={placeholder} value={search} onChange={(e) => onSearch(e.target.value)} />
        </InputGroup>
        {selects.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => setOpen(true)} aria-haspopup="dialog">
            <FilterIcon />
            Filters
            {on.length > 0 && (
              <Box as="span" bg="black" color="white" borderRadius="full" minW="5" h="5" px="1.5" fontSize="xs" lineHeight="5" textAlign="center">{on.length}</Box>
            )}
          </Button>
        )}
        {active && <Text fontSize="sm" color="gray.700" aria-live="polite">Showing {shown} of {total}</Text>}
      </Flex>

      {on.length > 0 && (
        <Flex gap="2" align="center" wrap="wrap">
          {on.map((s) => (
            <Button key={s.label} size="xs" variant="subtle" onClick={() => s.onChange('')} title={`Remove the ${s.label} filter`}>
              {s.label}: {s.options.find((o) => o.value === s.value)?.label ?? s.value}
              <CloseIcon size={12} />
            </Button>
          ))}
          <Button size="xs" variant="ghost" onClick={clearAll}>Clear all</Button>
        </Flex>
      )}

      <Drawer.Root open={open} onOpenChange={(e) => setOpen(e.open)} placement="end" size="sm">
        <Portal>
          <Drawer.Backdrop />
          <Drawer.Positioner>
            <Drawer.Content>
              <Drawer.Header>
                <Drawer.Title display="flex" alignItems="center" gap="2"><FilterIcon size={18} />Filters</Drawer.Title>
              </Drawer.Header>
              <Drawer.Body>
                <Stack gap="5">
                  {selects.map((s) => (
                    <Field.Root key={s.label}>
                      <Field.Label>{s.label}</Field.Label>
                      <NativeSelect.Root>
                        <NativeSelect.Field value={s.value} onChange={(e) => s.onChange(e.target.value)} borderColor="gray.400">
                          <option value="">All</option>
                          {s.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </NativeSelect.Field>
                        <NativeSelect.Indicator />
                      </NativeSelect.Root>
                    </Field.Root>
                  ))}
                </Stack>
              </Drawer.Body>
              <Drawer.Footer justifyContent="space-between">
                <Button variant="ghost" onClick={clearAll} disabled={!active}>Clear all</Button>
                <Button onClick={() => setOpen(false)}>Show {shown} result{shown === 1 ? '' : 's'}</Button>
              </Drawer.Footer>
              <Drawer.CloseTrigger asChild>
                <Button variant="ghost" size="sm" position="absolute" top="3" right="3" aria-label="Close filters"><CloseIcon /></Button>
              </Drawer.CloseTrigger>
            </Drawer.Content>
          </Drawer.Positioner>
        </Portal>
      </Drawer.Root>
    </Stack>
  )
}

/** True when every word typed in the search box appears somewhere in the given text, ignoring case. */
export function matchesSearch(search: string, ...fields: (string | null | undefined)[]): boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const text = fields.filter(Boolean).join(' ').toLowerCase()
  return words.every((w) => text.includes(w))
}

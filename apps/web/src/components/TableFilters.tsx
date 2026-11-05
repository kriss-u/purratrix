'use client'

import { Button, Flex, Input, NativeSelect, Text } from '@chakra-ui/react'

export type FilterSelect = {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}

/**
 * The row of filters above a table: a search box and any number of dropdowns, each starting at "All". Shows how many rows match and a Clear button once a filter is on.
 */
export function TableFilters({ search, onSearch, placeholder, selects = [], shown, total }: {
  search: string
  onSearch: (value: string) => void
  placeholder: string
  selects?: FilterSelect[]
  shown: number
  total: number
}) {
  const active = search.trim() !== '' || selects.some((s) => s.value !== '')
  return (
    <Flex gap="3" align="center" wrap="wrap">
      <Input
        type="search"
        aria-label="Search the table"
        w={{ base: 'full', md: '260px' }}
        size="sm"
        borderColor="gray.400"
        placeholder={placeholder}
        value={search}
        onChange={(e) => onSearch(e.target.value)}
      />
      {selects.map((s) => (
        <NativeSelect.Root key={s.label} size="sm" w="auto" minW="150px">
          <NativeSelect.Field aria-label={s.label} value={s.value} onChange={(e) => s.onChange(e.target.value)} borderColor="gray.400">
            <option value="">{s.label}: all</option>
            {s.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </NativeSelect.Field>
          <NativeSelect.Indicator />
        </NativeSelect.Root>
      ))}
      {active && (
        <>
          <Button size="sm" variant="ghost" onClick={() => { onSearch(''); selects.forEach((s) => s.onChange('')) }}>Clear</Button>
          <Text fontSize="sm" color="gray.700" aria-live="polite">Showing {shown} of {total}</Text>
        </>
      )}
    </Flex>
  )
}

/** True when every word typed in the search box appears somewhere in the given text, ignoring case. */
export function matchesSearch(search: string, ...fields: (string | null | undefined)[]): boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const text = fields.filter(Boolean).join(' ').toLowerCase()
  return words.every((w) => text.includes(w))
}

'use client'

import { Table } from '@chakra-ui/react'
import { useMemo, useState } from 'react'
import { SortAscIcon, SortDescIcon, SortIcon } from './editor/icons'

/** The column a table is sorted by, and which way; null keeps the original order. */
export type Sort = {
  /** The column's key. */
  key: string
  /** Which way. */
  dir: 'asc' | 'desc'
} | null

/** What a column sorts by. Empty values go last. */
export type SortValue = string | number | boolean | null | undefined

/** What `useTableSort` gives the table. */
export type TableSort<T> = {
  /** The rows, sorted. */
  sorted: T[]
  /** How they are sorted now. */
  sort: Sort
  /** Cycles a column through ascending, descending and unsorted. */
  toggle: (key: string) => void
}

/**
 * Sorts rows by one column at a time. Clicking a header cycles ascending, descending, then back to the original order.
 * `getters` maps each sortable column key to the value to compare for a row.
 */
export function useTableSort<T>(rows: T[], getters: Record<string, (row: T) => SortValue>): TableSort<T> {
  const [sort, setSort] = useState<Sort>(null)
  const sorted = useMemo(() => {
    const get = sort && getters[sort.key]
    if (!sort || !get) return rows
    const factor = sort.dir === 'asc' ? 1 : -1
    const empty = (v: SortValue) => v === null || v === undefined || v === ''
    return [...rows].sort((a, b) => {
      const x = get(a)
      const y = get(b)
      if (empty(x) || empty(y)) return empty(x) === empty(y) ? 0 : empty(x) ? 1 : -1
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * factor
      return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }) * factor
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort])
  const toggle = (key: string) =>
    setSort((s) => (s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null))
  return { sorted, sort, toggle }
}

/** A column header that sorts the table when clicked and shows the current direction. */
export function SortHeader({ label, sortKey, sort, onSort, pl }: {
  label: string
  sortKey: string
  sort: Sort
  onSort: (key: string) => void
  pl?: string
}) {
  const dir = sort?.key === sortKey ? sort.dir : null
  const Icon = dir === 'asc' ? SortAscIcon : dir === 'desc' ? SortDescIcon : SortIcon
  return (
    <Table.ColumnHeader pl={pl} aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        title={`Sort by ${label.toLowerCase()}`}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500, color: dir ? 'black' : '#3f3f46', cursor: 'pointer' }}
      >
        {label}
        <span style={{ opacity: dir ? 1 : 0.5, display: 'inline-flex' }}><Icon size={14} /></span>
      </button>
    </Table.ColumnHeader>
  )
}

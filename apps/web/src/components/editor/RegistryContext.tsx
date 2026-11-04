'use client'

import type { BlockInput, Registry, TermT } from '@ecm/graph-core'
import { createContext, useContext } from 'react'

const RegistryContext = createContext<Registry>({ nodes: {}, connectors: {} })

export const RegistryProvider = RegistryContext.Provider

/**
 * Reads the site-wide node and connector registry inside the editor.
 */
export function useRegistry(): Registry {
  return useContext(RegistryContext)
}

const BlockLibraryContext = createContext<Map<string, BlockInput>>(new Map())

export const BlockLibraryProvider = BlockLibraryContext.Provider

/**
 * Reads the shared blocks (by id) that the roadmap editor can place and draw.
 */
export function useBlockLibrary(): Map<string, BlockInput> {
  return useContext(BlockLibraryContext)
}

export type TermState = { term: TermT | null; degreeLevel: string | null; termDates: Record<string, string>; locked: boolean }

const TermContext = createContext<TermState>({ term: null, degreeLevel: null, termDates: {}, locked: false })

export const TermProvider = TermContext.Provider

/**
 * Reads the roadmap's term and the date of each kind of deadline for it. Steps that follow the term show these dates.
 */
export function useTerm(): TermState {
  return useContext(TermContext)
}

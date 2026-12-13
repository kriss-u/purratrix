'use client'

import type { Registry, TermT } from '@purratrix/graph-core'
import { createContext, useContext } from 'react'

const RegistryContext = createContext<Registry>({ nodes: {}, connectors: {} })

export const RegistryProvider = RegistryContext.Provider

/**
 * Reads the site-wide node and connector registry inside the editor.
 */
export function useRegistry(): Registry {
  return useContext(RegistryContext)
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

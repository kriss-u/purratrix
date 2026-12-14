'use client'

import type { Registry, TermT } from '@purratrix/graph-core'
import { createContext, useContext } from 'react'

const RegistryContext = createContext<Registry>({ nodes: {}, connectors: {} })

/** Gives the editor's parts the site-wide node and connector registry. */
export const RegistryProvider = RegistryContext.Provider

/**
 * Reads the site-wide node and connector registry inside the editor.
 */
export function useRegistry(): Registry {
  return useContext(RegistryContext)
}

/** The schedule a roadmap's default dates come from, and whether it is passed down from a category (`from` names it) or chosen for this roadmap. */
export type ScheduleUse = {
  /** The schedule's public id. */
  id: string
  /** Its name. */
  name: string
  /** Whether it comes from a category above. */
  inherited: boolean
  /** The category that set it, when inherited. */
  from?: string | null
}

/** A roadmap's term and dates, as the editor's parts read them. */
export type TermState = {
  /** Its term, if set. */
  term: TermT | null
  /** The schedule its default dates come from. */
  schedule: ScheduleUse | null
  /** The schedule it sets itself; null follows its category. */
  ownScheduleId: string | null
  /** The date of each kind of deadline for the term, by key. */
  termDates: Record<string, string>
  /** Whether the term, schedule and dates are locked. */
  locked: boolean
}

const TermContext = createContext<TermState>({ term: null, schedule: null, ownScheduleId: null, termDates: {}, locked: false })

/** Gives the editor's parts the roadmap's term and dates. */
export const TermProvider = TermContext.Provider

/**
 * Reads the roadmap's term and the date of each kind of deadline for it. Steps that follow the term show these dates.
 */
export function useTerm(): TermState {
  return useContext(TermContext)
}

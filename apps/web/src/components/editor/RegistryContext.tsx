'use client'

import type { Registry } from '@ecm/graph-core'
import { createContext, useContext } from 'react'

const RegistryContext = createContext<Registry>({ nodes: {}, connectors: {} })

export const RegistryProvider = RegistryContext.Provider

/**
 * Reads the site-wide node and connector registry inside the editor.
 */
export function useRegistry(): Registry {
  return useContext(RegistryContext)
}

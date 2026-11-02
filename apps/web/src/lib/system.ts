import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react'

const config = defineConfig({
  theme: {
    tokens: {
      fonts: {
        heading: { value: 'var(--font-plex), system-ui, sans-serif' },
        body: { value: 'var(--font-plex), system-ui, sans-serif' },
      },
    },
  },
  globalCss: {
    'html, body': { bg: 'white', color: 'black' },
  },
})

export const system = createSystem(defaultConfig, config)

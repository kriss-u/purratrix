import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react'

/**
 * The theme follows the hi-fi Figma file, which is built on the stock Chakra tokens: black solid buttons,
 * zinc borders, 4px control radii and IBM Plex Sans. Only the font is overridden here.
 */
const config = defineConfig({
  theme: {
    tokens: {
      fonts: {
        heading: { value: 'var(--font-plex), system-ui, sans-serif' },
        body: { value: 'var(--font-plex), system-ui, sans-serif' },
      },
    },
    semanticTokens: {
      colors: {
        'app.canvas': { value: '{colors.white}' },
      },
    },
  },
  globalCss: {
    'html, body': { bg: 'bg', color: 'fg' },
  },
})

/** The Chakra UI theme the app is rendered with. */
export const system = createSystem(defaultConfig, config)

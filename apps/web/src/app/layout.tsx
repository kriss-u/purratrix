import type { Metadata } from 'next'
import { IBM_Plex_Sans } from 'next/font/google'
import { Providers } from '@/components/Providers'

const plex = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plex',
})

/** The site's title and description, for the browser tab and link previews. */
export const metadata: Metadata = {
  title: 'Purratrix',
  description: 'One ordered path from first interest to first job.',
}

/**
 * Root layout: loads IBM Plex Sans and mounts the Chakra and Apollo providers.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={plex.variable} suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}

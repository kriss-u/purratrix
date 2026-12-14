'use client'

import { Box, type SystemStyleObject } from '@chakra-ui/react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** How rendered markdown looks. The reader and the editor share it, so the editor looks like what readers will see. */
export const markdownCss: SystemStyleObject = {
  '& > *:first-of-type': { marginTop: 0 },
  '& > *:last-of-type': { marginBottom: 0 },
  '& p, & ul, & ol, & blockquote, & pre, & table': { marginBlock: '0.6em' },
  '& h1, & h2, & h3, & h4': { fontWeight: 600, lineHeight: 1.3, marginTop: '1em', marginBottom: '0.4em' },
  '& h1': { fontSize: '1.5em' },
  '& h2': { fontSize: '1.25em' },
  '& h3': { fontSize: '1.1em' },
  '& h4': { fontSize: '1em' },
  '& ul, & ol': { paddingInlineStart: '1.4em' },
  '& ul': { listStyle: 'disc' },
  '& ol': { listStyle: 'decimal' },
  '& a': { color: '#2563EB', textDecoration: 'underline' },
  '& blockquote': { borderLeft: '3px solid #d4d4d8', paddingLeft: '0.8em', color: '#52525b' },
  '& code': { fontFamily: 'monospace', fontSize: '0.9em', background: '#f4f4f5', padding: '0.1em 0.3em', borderRadius: '4px' },
  '& pre': { background: '#f4f4f5', padding: '0.7em', borderRadius: '6px', overflowX: 'auto' },
  '& pre code': { background: 'transparent', padding: 0 },
  '& hr': { border: 0, borderTop: '1px solid #e4e4e7', marginBlock: '1em' },
  '& table': { borderCollapse: 'collapse' },
  '& th, & td': { border: '1px solid #e4e4e7', padding: '0.3em 0.6em' },
}

/** What `Markdown` takes. */
export type MarkdownProps = {
  /** The markdown to render. It may come from a roadmap's author, so it is treated as untrusted. */
  children: string
}

/**
 * Renders markdown text. Raw HTML in the text is not rendered. Links open in a new tab.
 */
export function Markdown({ children }: MarkdownProps) {
  return (
    <Box
      fontSize="sm"
      color="gray.800"
      lineHeight="1.6"
      css={markdownCss}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{ a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" /> }}
      >
        {children}
      </ReactMarkdown>
    </Box>
  )
}
